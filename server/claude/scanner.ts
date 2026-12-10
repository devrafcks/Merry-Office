// Lê os arquivos locais do Claude Code em ~/.claude:
//  - sessions/*.json: sessões abertas agora (pid, pasta, nome)
//  - projects/<pasta>/<sessão>.jsonl: transcript de cada sessão
// Com isso o escritório funciona mesmo sem hooks e calcula tokens e custo do dia.
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { costOf } from '../../shared/pricing.ts';
import { diaSP, trunc } from '../../shared/time.ts';
import type { TerminalLine } from '../../shared/types.ts';
import { env } from '../env.ts';
import { emptyStats, store } from '../store.ts';
import { describeTool } from './describe.ts';

const projectsDir = join(env.claudeHome, 'projects');
const sessionsDir = join(env.claudeHome, 'sessions');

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
  const files = await readdir(sessionsDir).catch(() => [] as string[]);
  const vivos = new Set<string>();
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    try {
      const info = JSON.parse(await readFile(join(sessionsDir, f), 'utf8'));
      if (!info.sessionId || !info.cwd) continue;
      if (typeof info.pid === 'number' && !vivo(info.pid)) continue;
      vivos.add(info.sessionId);
      const s = store.ensureSession(info.sessionId, info.cwd);
      if (info.name && s.nome !== info.name) {
        s.nome = trunc(String(info.name), 40);
        store.changed();
      }
    } catch {
      /* arquivo sendo escrito, tenta de novo depois */
    }
  }
  for (const [id, m] of store.meta) m.vivo = vivos.has(id);
}

// ---------- índice de transcripts ----------

const transcriptIndex = new Map<string, string>();

async function indexTranscripts() {
  const dirs = await readdir(projectsDir, { withFileTypes: true }).catch(() => []);
  const agora = Date.now();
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

// ---------- tokens e custo do dia ----------

const offsets = new Map<string, { pos: number; resto: string }>();
const vistos = new Set<string>();
const porSessao = new Map<string, { tokens: number; custo: number }>();

async function listarJsonl(dir: string, prof = 0, out: string[] = []): Promise<string[]> {
  if (prof > 4) return out;
  const items = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const it of items) {
    const p = join(dir, it.name);
    if (it.isDirectory()) await listarJsonl(p, prof + 1, out);
    else if (it.name.endsWith('.jsonl')) out.push(p);
  }
  return out;
}

async function scanTokens() {
  const hoje = diaSP();
  if (store.stats.data !== hoje) {
    store.stats = emptyStats(hoje);
    offsets.clear();
    vistos.clear();
    porSessao.clear();
  }
  const stats = store.stats;
  const limite = Date.now() - 26 * 3600_000;
  let mudou = false;

  for (const f of await listarJsonl(projectsDir)) {
    const st = await stat(f).catch(() => null);
    if (!st || st.mtimeMs < limite) continue;
    let off = offsets.get(f) ?? { pos: 0, resto: '' };
    if (st.size < off.pos) off = { pos: 0, resto: '' };
    if (st.size === off.pos) continue;

    const fh = await open(f, 'r');
    let chunk = '';
    try {
      const len = st.size - off.pos;
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, off.pos);
      chunk = buf.toString('utf8');
    } finally {
      await fh.close();
    }
    const texto = off.resto + chunk;
    const rows = texto.split('\n');
    const resto = rows.pop() ?? '';
    offsets.set(f, { pos: st.size, resto });

    for (const row of rows) {
      if (!row.includes('"usage"') || !row.includes('"assistant"')) continue;
      let e: any;
      try {
        e = JSON.parse(row);
      } catch {
        continue;
      }
      if (e.type !== 'assistant') continue;
      const u = e.message?.usage;
      const model: string = e.message?.model || '';
      if (!u || !model || model.startsWith('<')) continue;
      if (!e.timestamp || diaSP(new Date(e.timestamp)) !== hoje) continue;
      const chave = e.message?.id || e.requestId || e.uuid;
      if (!chave || vistos.has(chave)) continue;
      vistos.add(chave);

      const input = u.input_tokens ?? 0;
      const output = u.output_tokens ?? 0;
      const cw = u.cache_creation_input_tokens ?? 0;
      const cr = u.cache_read_input_tokens ?? 0;
      const tokens = input + output + cw + cr;
      const custo = costOf(model, u);
      stats.input += input;
      stats.output += output;
      stats.cacheWrite += cw;
      stats.cacheRead += cr;
      stats.total += tokens;
      stats.custo += custo;
      const pm = (stats.porModelo[model] ??= { tokens: 0, custo: 0 });
      pm.tokens += tokens;
      pm.custo += custo;
      if (e.sessionId) {
        const ps = porSessao.get(e.sessionId) ?? { tokens: 0, custo: 0 };
        ps.tokens += tokens;
        ps.custo += custo;
        porSessao.set(e.sessionId, ps);
      }
      mudou = true;
    }
  }
  stats.sessoesHoje = porSessao.size;
  for (const s of store.sessoes.values()) {
    const ps = porSessao.get(s.id);
    if (ps && (ps.tokens !== s.tokensHoje || ps.custo !== s.custoHoje)) {
      s.tokensHoje = ps.tokens;
      s.custoHoje = ps.custo;
      mudou = true;
    }
  }
  if (mudou) store.changed();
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
    const txt = await readFile(join(env.claudeHome, 'settings.json'), 'utf8');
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
  await scanTokens().catch((e) => console.error('[merry] erro contando tokens:', e));
  setInterval(cicloRapido, 2500);
  setInterval(() => indexTranscripts().catch(() => {}), 15_000);
  setInterval(() => scanTokens().catch((e) => console.error('[merry] erro contando tokens:', e)), 8000);
}
