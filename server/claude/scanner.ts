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

async function refreshTranscript(id: string, path: string) {
  const st = await stat(path).catch(() => null);
  if (!st) return;
  if (lastMtime.get(path) === st.mtimeMs) return;
  lastMtime.set(path, st.mtimeMs);

  const { text, cortado } = await readTail(path, 256 * 1024);
  const rows = text.split('\n');
  if (cortado) rows.shift();

  const linhas: TerminalLine[] = [];
  let ultimo: Ultimo | null = null;
  let cwd = '';
  let titulo = '';

  for (const row of rows) {
    if (!row) continue;
    let e: any;
    try {
      e = JSON.parse(row);
    } catch {
      continue;
    }
    if (e.type === 'custom-title' && e.customTitle) titulo = e.customTitle;
    if (e.type === 'agent-name' && e.agentName && !titulo) titulo = e.agentName;
    if (e.cwd) cwd = e.cwd;
    if (e.type !== 'user' && e.type !== 'assistant') continue;
    if (e.isSidechain || e.isMeta) continue;
    const ts: string = e.timestamp || new Date(st.mtimeMs).toISOString();
    const content = e.message?.content;

    if (e.type === 'user') {
      if (typeof content === 'string') {
        if (content.startsWith('[Request interrupted')) {
          linhas.push({ ts, tipo: 'sistema', texto: 'você interrompeu' });
          ultimo = { kind: 'interrompido' };
        } else if (!content.startsWith('<')) {
          if (env.terminalTexto) linhas.push({ ts, tipo: 'prompt', texto: trunc(content, 160) });
          ultimo = { kind: 'prompt' };
        }
        continue;
      }
      if (!Array.isArray(content)) continue;
      for (const b of content) {
        if (b?.type === 'text' && typeof b.text === 'string') {
          if (b.text.startsWith('[Request interrupted')) {
            linhas.push({ ts, tipo: 'sistema', texto: 'você interrompeu' });
            ultimo = { kind: 'interrompido' };
          } else if (!b.text.startsWith('<')) {
            if (env.terminalTexto) linhas.push({ ts, tipo: 'prompt', texto: trunc(b.text, 160) });
            ultimo = { kind: 'prompt' };
          }
        } else if (b?.type === 'tool_result') {
          const erro = b.is_error === true;
          if (erro) linhas.push({ ts, tipo: 'erro', texto: trunc(textoDe(b.content) || 'erro na ferramenta', 160) });
          ultimo = { kind: 'result', erro };
        }
      }
      continue;
    }

    if (!Array.isArray(content)) continue;
    for (const b of content) {
      if (b?.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        if (env.terminalTexto) linhas.push({ ts, tipo: 'texto', texto: trunc(b.text, 200) });
        ultimo = { kind: 'text' };
      } else if (b?.type === 'tool_use') {
        const d = describeTool(String(b.name), b.input);
        linhas.push({ ts, tipo: 'tool', texto: d.linha });
        ultimo = { kind: 'tool', name: String(b.name), input: b.input };
      }
    }
  }

  const s = store.ensureSession(id, cwd || undefined, path);
  if (titulo && s.nome !== trunc(titulo, 40)) s.nome = trunc(titulo, 40);

  // terminal: linhas do transcript + avisos de sistema que vieram dos hooks
  const sistema = s.terminal.filter((l) => l.tipo === 'sistema' && !l.texto.startsWith('você interrompeu'));
  const juntas = [...linhas.slice(-120), ...sistema].sort((a, b) => a.ts.localeCompare(b.ts));
  s.terminal = juntas.slice(-150);

  const meta = store.metaOf(id);
  const hooksFrescos = Date.now() - meta.ultimoHook < HOOK_FRESCO_MS;
  if (!hooksFrescos && !s.pendente) derivarEstado(id, st.mtimeMs, ultimo);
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
