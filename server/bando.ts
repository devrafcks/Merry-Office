// Busca o estado dos bots do bando no Worker "bando-status" (Cloudflare).
// O token fica só aqui no servidor local: o navegador nunca o vê.
import { ESTADOS, type BotState, type Estado } from '../shared/types.ts';
import { env } from './env.ts';
import { store } from './store.ts';

interface RemoteAgent {
  id: string;
  estado: Estado;
  acao: string;
  tarefa?: string;
  desde: string;
  atualizado: string;
  eventos?: BotState['eventos'];
}

function aplicar(remotos: RemoteAgent[]) {
  for (const r of remotos) {
    if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(r.id) || !ESTADOS.includes(r.estado)) continue;
    const b = store.ensureBot(r.id);
    // só aplica se o Worker tiver algo mais novo (status local pode ter chegado antes)
    if (store.botsComSinal.has(r.id) && r.atualizado <= b.atualizado) continue;
    store.botsComSinal.add(r.id);
    b.estado = r.estado;
    b.acao = r.acao;
    b.tarefa = r.tarefa;
    b.desde = r.desde;
    b.atualizado = r.atualizado;
    b.eventos = (r.eventos ?? []).slice(0, 50);
    store.changed();
  }
}

async function consultar() {
  try {
    const res = await fetch(`${env.bandoUrl}/agents`, {
      headers: { Authorization: `Bearer ${env.bandoToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(res.status === 401 ? 'token recusado pelo Worker' : `Worker respondeu ${res.status}`);
    const body = (await res.json()) as { agents: RemoteAgent[] };
    aplicar(body.agents ?? []);
    if (!store.bando.online || store.bando.erro) {
      store.bando = { configurado: true, online: true };
      store.changed();
    }
  } catch (e: any) {
    const erro = e?.name === 'TimeoutError' ? 'Worker não respondeu' : String(e?.message ?? e);
    if (store.bando.online || store.bando.erro !== erro) {
      store.bando = { configurado: true, online: false, erro };
      store.changed();
    }
  }
}

export function startBando() {
  if (!env.bandoUrl || !env.bandoToken) {
    store.bando = { configurado: false, online: false };
    return;
  }
  store.bando = { configurado: true, online: false };
  consultar();
  setInterval(consultar, env.bandoPollS * 1000);
}

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const limpar = (v: unknown, n = 140) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);

/**
 * POST /api/status no próprio localhost, mesmo formato do Worker.
 * Serve para bots que rodam neste computador e não precisam passar pela nuvem.
 */
export function receberStatusLocal(body: any): { ok: true } | { ok: false; erro: string } {
  if (!body || typeof body !== 'object') return { ok: false, erro: 'corpo precisa ser JSON' };
  const id = limpar(body.agent, 32).toLowerCase();
  if (!ID_RE.test(id)) return { ok: false, erro: 'campo "agent" inválido (use letras minúsculas, números, - ou _)' };
  const estado = String(body.estado ?? '') as Estado;
  if (!ESTADOS.includes(estado)) return { ok: false, erro: `campo "estado" precisa ser um de: ${ESTADOS.join(', ')}` };
  const b = store.ensureBot(id);
  store.botsComSinal.add(id);
  store.setEstado(b, estado, limpar(body.acao), body.tarefa ? limpar(body.tarefa) : '');
  return { ok: true };
}
