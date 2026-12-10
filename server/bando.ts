// Tripulação do bando (Grok Bot), sempre automática:
//  - um bot entra no navio quando manda o primeiro status (pelo Worker ou direto no localhost)
//  - sai quando é excluído (DELETE) ou quando some do Worker
// O token fica só aqui no servidor local: o navegador nunca o vê.
import type { PerfilBot } from '../agents.config.ts';
import { ESTADOS, type BotState, type Estado } from '../shared/types.ts';
import { env } from './env.ts';
import { store } from './store.ts';

interface RemoteAgent {
  id: string;
  perfil?: PerfilBot;
  estado: Estado;
  acao: string;
  tarefa?: string;
  desde: string;
  atualizado: string;
  eventos?: BotState['eventos'];
}

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;

const limpar = (v: unknown, n = 140) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);

function lerPerfil(v: unknown): PerfilBot | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const p = v as Record<string, unknown>;
  const hex = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : undefined);
  const palavra = (x: unknown) => (typeof x === 'string' && /^[a-z_]{1,24}$/.test(x) ? x : undefined);
  const perfil: PerfilBot = {
    nome: p.nome ? limpar(p.nome, 40) : undefined,
    funcao: p.funcao ? limpar(p.funcao, 80) : undefined,
    lugar: palavra(p.lugar),
    acessorio: palavra(p.acessorio),
    cor: hex(p.cor),
    cabelo: hex(p.cabelo),
    cabeloLongo: typeof p.cabeloLongo === 'boolean' ? p.cabeloLongo : undefined,
  };
  const limpo = Object.fromEntries(Object.entries(perfil).filter(([, x]) => x !== undefined && x !== ''));
  return Object.keys(limpo).length ? (limpo as PerfilBot) : undefined;
}

function aplicar(remotos: RemoteAgent[]) {
  const presentes = new Set<string>();
  for (const r of remotos) {
    if (!ID_RE.test(r.id) || !ESTADOS.includes(r.estado)) continue;
    presentes.add(r.id);
    const novo = !store.bots.has(r.id);
    const b = store.ensureBot(r.id);
    if (store.origemBot.get(r.id) !== 'local') store.origemBot.set(r.id, 'worker');
    const perfilMudou = JSON.stringify(b.perfil ?? null) !== JSON.stringify(r.perfil ?? null);
    // só aplica se o Worker tiver algo mais novo (status local pode ter chegado antes)
    if (!novo && !perfilMudou && r.atualizado <= b.atualizado) continue;
    b.perfil = r.perfil;
    if (novo || r.atualizado > b.atualizado) {
      b.estado = r.estado;
      b.acao = r.acao;
      b.tarefa = r.tarefa;
      b.desde = r.desde;
      b.atualizado = r.atualizado;
      b.eventos = (r.eventos ?? []).slice(0, 50);
    }
    store.changed();
  }
  // quem foi excluído no Worker sai do navio
  for (const [id, origem] of store.origemBot) {
    if (origem === 'worker' && !presentes.has(id)) store.removeBot(id);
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
  if (!store.origemBot.has(id)) store.origemBot.set(id, 'local');
  const perfil = lerPerfil(body.perfil);
  if (perfil) b.perfil = perfil;
  store.setEstado(b, estado, limpar(body.acao), body.tarefa ? limpar(body.tarefa) : '');
  return { ok: true };
}

/** Tira um bot do navio. Se ele veio do Worker, apaga lá também. */
export async function removerBot(id: string): Promise<{ ok: boolean; erro?: string }> {
  if (!ID_RE.test(id)) return { ok: false, erro: 'id inválido' };
  if (store.origemBot.get(id) === 'worker' && env.bandoUrl && env.bandoToken) {
    try {
      const res = await fetch(`${env.bandoUrl}/agents/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${env.bandoToken}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok && res.status !== 404) return { ok: false, erro: `o Worker respondeu ${res.status}` };
    } catch {
      return { ok: false, erro: 'o Worker não respondeu' };
    }
  }
  return store.removeBot(id) ? { ok: true } : { ok: false, erro: 'esse bot não está no navio' };
}
