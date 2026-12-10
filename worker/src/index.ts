// bando-status: recebe o estado dos bots do Grok Bot e entrega para o Merry Office.
//
//   POST /status   { agent, estado, acao, tarefa?, ts? }   (Authorization: Bearer <token>)
//   GET  /agents   último estado de cada bot + 50 eventos recentes
//   GET  /stream   Server-Sent Events com cada mudança
//   DELETE /agents/<id>   tira o bot do navio (ele volta se mandar status de novo)
//
// O status pode trazer um "perfil" opcional para o bot criar o próprio boneco:
//   { nome, funcao, lugar, acessorio, cor: "#rrggbb", cabelo: "#rrggbb", cabeloLongo }
//
// Guarda só estado, ação curta e título da tarefa. Nunca conteúdo de conversa.
import { DurableObject } from 'cloudflare:workers';

export interface Env {
  BANDO: DurableObjectNamespace<Bando>;
  BANDO_STATUS_TOKEN: string;
}

const ESTADOS = ['trabalhando', 'pensando', 'esperando_voce', 'erro', 'ocioso', 'terminou'] as const;
type Estado = (typeof ESTADOS)[number];
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const IDLE_MS = 30 * 60_000;
const MAX_EVENTOS = 50;
const MAX_AGENTES = 100;
const MAX_TEXTO = 140;

interface Evento {
  ts: string;
  estado: Estado;
  acao: string;
  tarefa?: string;
}

interface Perfil {
  nome?: string;
  funcao?: string;
  lugar?: string;
  acessorio?: string;
  cor?: string;
  cabelo?: string;
  cabeloLongo?: boolean;
}

function lerPerfil(v: unknown): Perfil | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const p = v as Record<string, unknown>;
  const hex = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : undefined);
  const palavra = (x: unknown) => (typeof x === 'string' && /^[a-z_]{1,24}$/.test(x) ? x : undefined);
  const perfil: Perfil = {
    nome: p.nome ? limpar(p.nome, 40) : undefined,
    funcao: p.funcao ? limpar(p.funcao, 80) : undefined,
    lugar: palavra(p.lugar),
    acessorio: palavra(p.acessorio),
    cor: hex(p.cor),
    cabelo: hex(p.cabelo),
    cabeloLongo: typeof p.cabeloLongo === 'boolean' ? p.cabeloLongo : undefined,
  };
  const limpo = Object.fromEntries(Object.entries(perfil).filter(([, x]) => x !== undefined && x !== ''));
  return Object.keys(limpo).length ? (limpo as Perfil) : undefined;
}

interface Agente {
  id: string;
  perfil?: Perfil;
  estado: Estado;
  acao: string;
  tarefa?: string;
  desde: string;
  atualizado: string;
  eventos: Evento[];
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

const limpar = (v: unknown, n = MAX_TEXTO) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);

function tokenOk(req: Request, env: Env): boolean {
  const esperado = env.BANDO_STATUS_TOKEN;
  if (!esperado) return false;
  const h = req.headers.get('authorization') || '';
  const recebido = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  const enc = new TextEncoder();
  const a = enc.encode(recebido);
  const b = enc.encode(esperado);
  if (a.byteLength !== b.byteLength) {
    crypto.subtle.timingSafeEqual(b, b);
    return false;
  }
  return crypto.subtle.timingSafeEqual(a, b);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') {
      return new Response('bando-status v2 no ar. Use POST /status, GET /agents, GET /stream ou DELETE /agents/<id> com o token.\n');
    }
    if (!env.BANDO_STATUS_TOKEN) return json({ erro: 'BANDO_STATUS_TOKEN não configurado no Worker' }, 503);
    if (!tokenOk(req, env)) return json({ erro: 'token inválido' }, 401);
    const stub = env.BANDO.get(env.BANDO.idFromName('bando'));
    return stub.fetch(req);
  },
} satisfies ExportedHandler<Env>;

export class Bando extends DurableObject<Env> {
  private writers = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private enc = new TextEncoder();

  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (req.method === 'POST' && pathname === '/status') return this.status(req);
    if (req.method === 'GET' && pathname === '/agents') return json({ agents: await this.todos() });
    if (req.method === 'GET' && pathname === '/stream') return this.stream();
    const apagar = pathname.match(/^\/agents\/([a-z0-9][a-z0-9_-]{0,31})$/);
    if (req.method === 'DELETE' && apagar) return this.excluir(apagar[1]);
    return json({ erro: 'rota não encontrada' }, 404);
  }

  private async todos(): Promise<Agente[]> {
    const m = await this.ctx.storage.list<Agente>({ prefix: 'agent:' });
    return [...m.values()];
  }

  private async status(req: Request): Promise<Response> {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') return json({ erro: 'corpo precisa ser JSON' }, 400);

    const id = limpar(body.agent, 32).toLowerCase();
    if (!ID_RE.test(id)) return json({ erro: 'campo "agent" inválido (use letras minúsculas, números, - ou _)' }, 400);
    const estado = String(body.estado ?? '') as Estado;
    if (!ESTADOS.includes(estado)) return json({ erro: `campo "estado" precisa ser um de: ${ESTADOS.join(', ')}` }, 400);
    const acao = limpar(body.acao);
    const tarefa = body.tarefa ? limpar(body.tarefa) : undefined;

    const agora = Date.now();
    let tsMs = typeof body.ts === 'string' ? Date.parse(body.ts) : NaN;
    if (Number.isNaN(tsMs) || tsMs > agora + 5 * 60_000) tsMs = agora;
    const ts = new Date(tsMs).toISOString();

    const chave = `agent:${id}`;
    const anterior = await this.ctx.storage.get<Agente>(chave);
    if (!anterior) {
      const total = (await this.ctx.storage.list({ prefix: 'agent:', limit: MAX_AGENTES + 1 })).size;
      if (total >= MAX_AGENTES) return json({ erro: 'limite de agentes atingido' }, 429);
    }

    const evento: Evento = { ts, estado, acao, ...(tarefa ? { tarefa } : {}) };
    const perfil = lerPerfil(body.perfil) ?? anterior?.perfil;
    const agente: Agente = {
      id,
      ...(perfil ? { perfil } : {}),
      estado,
      acao,
      ...(tarefa ? { tarefa } : {}),
      desde: anterior && anterior.estado === estado ? anterior.desde : ts,
      atualizado: ts,
      eventos: [evento, ...(anterior?.eventos ?? [])].slice(0, MAX_EVENTOS),
    };
    await this.ctx.storage.put(chave, agente);

    // daqui a 30 min sem sinal, o bot vira ocioso
    const prazo = agora + IDLE_MS;
    const alarme = await this.ctx.storage.getAlarm();
    if (estado !== 'ocioso' && (!alarme || alarme > prazo)) await this.ctx.storage.setAlarm(prazo);

    this.transmitir('agent', agente);
    return json({ ok: true, agent: agente });
  }

  private async excluir(id: string): Promise<Response> {
    const existia = await this.ctx.storage.delete(`agent:${id}`);
    if (existia) this.transmitir('removido', { id });
    return json({ ok: true, removido: existia }, existia ? 200 : 404);
  }

  async alarm(): Promise<void> {
    const agora = Date.now();
    let proximo = Infinity;
    for (const a of await this.todos()) {
      if (a.estado === 'ocioso') continue;
      const vence = Date.parse(a.atualizado) + IDLE_MS;
      if (vence <= agora) {
        const ts = new Date(agora).toISOString();
        const acao = 'sem sinal há 30 min';
        const novo: Agente = {
          ...a,
          estado: 'ocioso',
          acao,
          desde: ts,
          atualizado: ts,
          eventos: [{ ts, estado: 'ocioso' as Estado, acao }, ...a.eventos].slice(0, MAX_EVENTOS),
        };
        await this.ctx.storage.put(`agent:${a.id}`, novo);
        this.transmitir('agent', novo);
      } else {
        proximo = Math.min(proximo, vence);
      }
    }
    if (proximo < Infinity) await this.ctx.storage.setAlarm(proximo);
  }

  private stream(): Response {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const w = writable.getWriter();
    this.writers.add(w);
    const fechar = () => {
      clearInterval(ping);
      this.writers.delete(w);
      w.close().catch(() => {});
    };
    const ping = setInterval(() => {
      w.write(this.enc.encode(`: ping\n\n`)).catch(fechar);
    }, 25_000);
    this.todos().then((agents) => {
      w.write(this.enc.encode(`event: snapshot\ndata: ${JSON.stringify({ agents })}\n\n`)).catch(fechar);
    });
    return new Response(readable, {
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', connection: 'keep-alive' },
    });
  }

  private transmitir(event: string, data: unknown) {
    const msg = this.enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    for (const w of this.writers) {
      w.write(msg).catch(() => this.writers.delete(w));
    }
  }
}
