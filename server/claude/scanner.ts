// Lê os arquivos locais do Claude Code (de cada conta, ~/.claude e ~/.claude-*):
//  - sessions/*.json: sessões abertas agora (pid, pasta, nome)
//  - projects/<pasta>/<sessão>.jsonl: transcript de cada sessão
// Com isso o escritório funciona mesmo sem hooks. Vale para todas as contas em env.contas.
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { trunc } from '../../shared/time.ts';
import type { TerminalLine } from '../../shared/types.ts';
import { env } from '../env.ts';
import { store } from '../store.ts';
import { describeTool } from './describe.ts';

const RECENTE_MS = 30 * 60_000;
const HOOK_FRESCO_MS = 5 * 60_000;

function vivo(pid: number): boolean {
  if (!env.checkPids) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e: any) {
    return e?.code === 'EPERM';
  }
}

// ---------- sessões abertas ----------

async function scanLive() {
  const vivos = new Set<string>();
  for (const { dir: home } of env.contas) {
    const sessionsDir = join(home, 'sessions');
    const files = await readdir(sessionsDir).catch(() => [] as string[]);
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      try {
        const info = JSON.parse(await readFile(join(sessionsDir, f), 'utf8'));
        if (!info.sessionId || !info.cwd) continue;
        if (typeof info.pid === 'number' && !vivo(info.pid)) continue;
        vivos.add(info.sessionId);
        const s = store.ensureSession(info.sessionId, info.cwd, transcriptIndex.get(info.sessionId));
        if (info.name && s.nome !== info.name) {
          s.nome = trunc(String(info.name), 40);
          store.changed();
        }
      } catch {
        /* arquivo sendo escrito, tenta de novo depois */
      }
    }
  }
  for (const [id, m] of store.meta) m.vivo = vivos.has(id);
}

// ---------- índice de transcripts ----------

const transcriptIndex = new Map<string, string>();
/** arquivos antigos já conferidos: não precisam de stat a cada volta */
const conferidoEm = new Map<string, number>();

async function indexTranscripts() {
  const agora = Date.now();
  for (const { dir: home } of env.contas) {
    const projectsDir = join(home, 'projects');
    const dirs = await readdir(projectsDir, { withFileTypes: true }).catch(() => []);
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const dir = join(projectsDir, d.name);
      const files = await readdir(dir).catch(() => [] as string[]);
      for (const f of files) {
        if (!f.endsWith('.jsonl')) continue;
        const id = f.slice(0, -6);
        const path = join(dir, f);
        transcriptIndex.set(id, path);
        if (!store.sessoes.has(id)) {
          // arquivo velho conferido há menos de 2 min: pula
          if (agora - (conferidoEm.get(path) ?? 0) < 120_000) continue;
          conferidoEm.set(path, agora);
          // sessões mexidas nos últimos 30 min entram no mar mesmo sem hook
          const st = await stat(path).catch(() => null);
          if (st && agora - st.mtimeMs < RECENTE_MS) {
            store.ensureSession(id, undefined, path);
            lastMtime.delete(path);
          }
        }
      }
    }
  }
}

// ---------- leitura do fim do transcript ----------

const lastMtime = new Map<string, number>();
const inicializada = new Set<string>();

async function readTail(path: string, bytes: number): Promise<{ text: string; cortado: boolean }> {
  const fh = await open(path, 'r');
  try {
    const { size } = await fh.stat();
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    await fh.read(buf, 0, buf.length, start);
    return { text: buf.toString('utf8'), cortado: start > 0 };
  } finally {
    await fh.close();
  }
}

type Ultimo =
  | { kind: 'tool'; name: string; input: any }
  | { kind: 'result'; erro: boolean }
  | { kind: 'prompt' }
  | { kind: 'text' }
  | { kind: 'interrompido' };

function textoDe(content: any): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((c) => (typeof c === 'string' ? c : c?.text ?? '')).join(' ');
  return '';
}

interface LeituraTranscript {
  pos: number;
  resto: string;
  linhas: TerminalLine[];
  ultimo: Ultimo | null;
  cwd: string;
  titulo: string;
}

/** Estado da leitura de cada transcript: depois da primeira vez, só lê o que foi acrescentado. */
const leituras = new Map<string, LeituraTranscript>();

async function lerDesde(path: string, pos: number, size: number): Promise<string> {
  const fh = await open(path, 'r');
  try {
    const buf = Buffer.alloc(size - pos);
    await fh.read(buf, 0, buf.length, pos);
    return buf.toString('utf8');
  } finally {
    await fh.close();
  }
}

function processarLinha(l: LeituraTranscript, row: string, mtimeIso: string) {
  if (!row) return;
  let e: any;
  try {
    e = JSON.parse(row);
  } catch {
    return;
  }
  if (e.type === 'custom-title' && e.customTitle) l.titulo = e.customTitle;
  if (e.type === 'agent-name' && e.agentName && !l.titulo) l.titulo = e.agentName;
  if (e.cwd) l.cwd = e.cwd;
  if (e.type !== 'user' && e.type !== 'assistant') return;
  if (e.isSidechain || e.isMeta) return;
  const ts: string = e.timestamp || mtimeIso;
  const content = e.message?.content;
  const linhas = l.linhas;

  if (e.type === 'user') {
    const blocos = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : [];
    for (const b of blocos) {
      if (b?.type === 'text' && typeof b.text === 'string') {
        if (b.text.startsWith('[Request interrupted')) {
          linhas.push({ ts, tipo: 'sistema', texto: 'você interrompeu' });
          l.ultimo = { kind: 'interrompido' };
        } else if (!b.text.startsWith('<')) {
          if (env.terminalTexto) linhas.push({ ts, tipo: 'prompt', texto: trunc(b.text, 160) });
          l.ultimo = { kind: 'prompt' };
        }
      } else if (b?.type === 'tool_result') {
        const erro = b.is_error === true;
        if (erro) linhas.push({ ts, tipo: 'erro', texto: trunc(textoDe(b.content) || 'erro na ferramenta', 160) });
        l.ultimo = { kind: 'result', erro };
      }
    }
    return;
  }

  if (!Array.isArray(content)) return;
  for (const b of content) {
    if (b?.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
      if (env.terminalTexto) linhas.push({ ts, tipo: 'texto', texto: trunc(b.text, 200) });
      l.ultimo = { kind: 'text' };
    } else if (b?.type === 'tool_use') {
      const d = describeTool(String(b.name), b.input);
      linhas.push({ ts, tipo: 'tool', texto: d.linha });
      l.ultimo = { kind: 'tool', name: String(b.name), input: b.input };
    }
  }
}

/**
 * Primeira leitura (ou arquivo reescrito): só o fim do arquivo, crescendo até achar
 * histórico suficiente (transcripts com imagens têm linhas enormes).
 */
async function lerInicio(path: string, size: number, mtimeIso: string): Promise<LeituraTranscript> {
  let l: LeituraTranscript = { pos: size, resto: '', linhas: [], ultimo: null, cwd: '', titulo: '' };
  for (const bytes of [256 * 1024, 1024 * 1024, 4 * 1024 * 1024]) {
    const { text, cortado } = await readTail(path, bytes);
    const rows = text.split('\n');
    if (cortado) rows.shift();
    const resto = text.endsWith('\n') ? '' : (rows.pop() ?? '');
    l = { pos: size, resto, linhas: [], ultimo: null, cwd: '', titulo: '' };
    for (const row of rows) processarLinha(l, row, mtimeIso);
    if (l.linhas.length >= 60 || !cortado) break;
  }
  return l;
}

async function refreshTranscript(id: string, path: string) {
  const st = await stat(path).catch(() => null);
  if (!st) return;
  if (lastMtime.get(path) === st.mtimeMs) return;
  lastMtime.set(path, st.mtimeMs);
  const mtimeIso = new Date(st.mtimeMs).toISOString();

  let l = leituras.get(path);
  if (!l || st.size < l.pos) {
    l = await lerInicio(path, st.size, mtimeIso);
    leituras.set(path, l);
  } else if (st.size > l.pos) {
    // depois: só o que foi acrescentado
    const novo = l.resto + (await lerDesde(path, l.pos, st.size));
    const rows = novo.split('\n');
    l.resto = rows.pop() ?? '';
    l.pos = st.size;
    for (const row of rows) processarLinha(l, row, mtimeIso);
  }
  if (l.linhas.length > 120) l.linhas.splice(0, l.linhas.length - 120);

  const s = store.ensureSession(id, l.cwd || undefined, path);
  if (l.titulo && s.nome !== trunc(l.titulo, 40)) s.nome = trunc(l.titulo, 40);

  // terminal: linhas do transcript + avisos de sistema que vieram dos hooks
  const sistema = s.terminal.filter((x) => x.tipo === 'sistema' && !x.texto.startsWith('você interrompeu'));
  const juntas = [...l.linhas, ...sistema].sort((a, b) => a.ts.localeCompare(b.ts));
  s.terminal = juntas.slice(-150);

  const meta = store.metaOf(id);
  const hooksFrescos = Date.now() - meta.ultimoHook < HOOK_FRESCO_MS;
  if (!hooksFrescos && !s.pendente) derivarEstado(id, st.mtimeMs, l.ultimo);
  store.changed();
}

function derivarEstado(id: string, mtime: number, ultimo: Ultimo | null) {
  const s = store.sessoes.get(id);
  if (!s) return;
  const idade = Date.now() - mtime;
  let estado: typeof s.estado = 'ocioso';
  let acao = 'descansando no convés';
  if (idade < RECENTE_MS && ultimo) {
    switch (ultimo.kind) {
      case 'tool': {
        const d = describeTool(ultimo.name, ultimo.input);
        if (idade < 5 * 60_000) {
          estado = d.pergunta ? 'esperando_voce' : 'trabalhando';
          acao = d.acao;
        }
        break;
      }
      case 'result':
        estado = ultimo.erro ? 'erro' : 'pensando';
        acao = ultimo.erro ? 'algo deu errado' : '...';
        break;
      case 'prompt':
        estado = 'pensando';
        acao = 'lendo seu pedido';
        break;
      case 'text':
        if (idade < 10 * 60_000) {
          estado = 'terminou';
          acao = 'terminou a tarefa';
        }
        break;
      case 'interrompido':
        estado = 'esperando_voce';
        acao = 'esperando sua resposta';
        break;
    }
  }
  const ts = new Date(mtime).toISOString();
  if (!inicializada.has(id)) {
    // primeira leitura: não conta como tarefa concluída agora
    inicializada.add(id);
    s.estado = estado;
    s.acao = acao;
    s.desde = ts;
    s.atualizado = ts;
    s.eventos.unshift({ ts, estado, acao });
    return;
  }
  if (s.estado !== estado || s.acao !== acao) store.setEstado(s, estado, acao, undefined, ts);
}

// ---------- laços ----------

let rodando = false;

async function cicloRapido() {
  if (rodando) return;
  rodando = true;
  try {
    await scanLive();
    for (const s of store.sessoes.values()) {
      const path = store.metaOf(s.id).transcript || transcriptIndex.get(s.id);
      if (path) {
        store.metaOf(s.id).transcript = path;
        await refreshTranscript(s.id, path);
      }
    }
    store.tick();
  } catch (e) {
    console.error('[merry] erro lendo ~/.claude:', e);
  } finally {
    rodando = false;
  }
}

async function checarHooks() {
  try {
    let txt = '';
    for (const c of env.contas) txt += await readFile(join(c.dir, 'settings.json'), 'utf8').catch(() => '');
    const eventoRecente = !!store.hooks.ultimoEvento && Date.now() - new Date(store.hooks.ultimoEvento).getTime() < 10 * 60_000;
    const instalados = txt.includes('merry-hook.mjs') || eventoRecente;
    if (instalados !== store.hooks.instalados) {
      store.hooks = { ...store.hooks, instalados };
      store.changed();
    }
  } catch {
    /* sem settings.json */
  }
}

export async function startScanner() {
  await checarHooks();
  setInterval(checarHooks, 20_000);
  await indexTranscripts();
  await cicloRapido();
  setInterval(cicloRapido, 2500);
  setInterval(() => indexTranscripts().catch(() => {}), 15_000);
}
