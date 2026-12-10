// Busca o estado dos bots do bando no Worker "bando-status" (Cloudflare).
// O token fica só aqui no servidor local: o navegador nunca o vê.
import { AGENT_BY_ID } from '../agents.config.ts';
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
    if (!AGENT_BY_ID[r.id] || !ESTADOS.includes(r.estado)) continue;
    const b = store.bots.get(r.id);
    if (!b) continue;
    if (b.atualizado === r.atualizado && b.estado === r.estado && b.acao === r.acao) continue;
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
