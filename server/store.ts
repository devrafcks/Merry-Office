import { EventEmitter } from 'node:events';
import { AGENTS } from '../agents.config.ts';
import type { AgentEvent, BotState, DayStats, Estado, SessionState, Snapshot, TerminalLine } from '../shared/types.ts';
import { diaSP } from '../shared/time.ts';
import { contaDoCaminho, env } from './env.ts';

const MAX_EVENTOS = 50;
const MAX_TERMINAL = 150;

export function emptyStats(data = diaSP()): DayStats {
  return { data, tarefasConcluidas: 0, sessoesHoje: 0 };
}

/** Nome do barco: a pasta do projeto (worktrees contam como o projeto de origem). */
export function projectName(cwd: string): string {
  const norm = cwd.replace(/\\/g, '/').replace(/\/+$/, '');
  const wt = norm.match(/^(.*)\/\.claude\/worktrees\/[^/]+/);
  const base = (wt ? wt[1] : norm).split('/').pop() || 'sem-pasta';
  return base;
}

interface SessionMeta {
  ultimoHook: number;
  transcript?: string;
  encerrada?: number;
  vivo: boolean;
}

class Store extends EventEmitter {
  bots = new Map<string, BotState>();
  sessoes = new Map<string, SessionState>();
  meta = new Map<string, SessionMeta>();
  stats: DayStats = emptyStats();
  bando: Snapshot['bando'] = { configurado: false, online: false };
  hooks: Snapshot['hooks'] = { instalados: false };
  /** clientes do navegador conectados e se a aba está visível */
  clientes = new Map<string, { visivel: boolean }>();
  /** bots que já mandaram algum status (os outros são só o lugar reservado) */
  botsComSinal = new Set<string>();
  private debounce: NodeJS.Timeout | null = null;

  constructor() {
    super();
    this.setMaxListeners(100);
    const agora = new Date().toISOString();
    for (const a of AGENTS) {
      this.bots.set(a.id, { id: a.id, estado: 'ocioso', acao: 'sem sinal do Grok Bot', desde: agora, atualizado: agora, eventos: [] });
    }
  }

  changed() {
    if (this.debounce) return;
    this.debounce = setTimeout(() => {
      this.debounce = null;
      this.emit('change');
    }, 250);
  }

  podeAprovar(): boolean {
    if (env.approvalTimeoutS <= 0) return false;
    for (const c of this.clientes.values()) if (c.visivel) return true;
    return false;
  }

  /** Bot que mandou status mas não está no agents.config.ts: entra no convés. */
  ensureBot(id: string): BotState {
    let b = this.bots.get(id);
    if (!b) {
      const agora = new Date().toISOString();
      b = { id, estado: 'ocioso', acao: 'acabou de embarcar', desde: agora, atualizado: agora, eventos: [] };
      this.bots.set(id, b);
      this.changed();
    }
    return b;
  }

  snapshot(): Snapshot {
    const hoje = diaSP();
    if (this.stats.data !== hoje) this.stats = emptyStats(hoje);
    this.stats.sessoesHoje = [...this.sessoes.values()].filter((s) => diaSP(new Date(s.atualizado)) === hoje).length;
    return {
      bots: [...this.bots.values()],
      sessoes: [...this.sessoes.values()].sort((a, b) => a.projeto.localeCompare(b.projeto) || a.id.localeCompare(b.id)),
      stats: this.stats,
      bando: this.bando,
      hooks: this.hooks,
      contas: env.contas.map((c) => c.conta),
      aprovacaoPeloNavegador: env.approvalTimeoutS > 0,
      agora: new Date().toISOString(),
    };
  }

  metaOf(id: string): SessionMeta {
    let m = this.meta.get(id);
    if (!m) {
      m = { ultimoHook: 0, vivo: false };
      this.meta.set(id, m);
    }
    return m;
  }

  ensureSession(id: string, cwd?: string, transcript?: string): SessionState {
    let s = this.sessoes.get(id);
    const meta = this.metaOf(id);
    if (transcript) meta.transcript = transcript;
    if (!s) {
      const agora = new Date().toISOString();
      const c = cwd || '';
      s = {
        id,
        projeto: projectName(c),
        cwd: c,
        nome: `tripulante ${id.slice(0, 4)}`,
        estado: 'ocioso',
        acao: 'subiu a bordo',
        desde: agora,
        atualizado: agora,
        eventos: [],
        terminal: [],
        conta: contaDoCaminho(transcript),
        viaHooks: false,
      };
      this.sessoes.set(id, s);
      this.changed();
    } else if (transcript && s.conta !== contaDoCaminho(transcript)) {
      s.conta = contaDoCaminho(transcript);
      this.changed();
    }
    if (cwd && !s.cwd) {
      s.cwd = cwd;
      s.projeto = projectName(cwd);
    }
    meta.encerrada = undefined;
    return s;
  }

  removeSession(id: string) {
    this.sessoes.delete(id);
    this.meta.delete(id);
    this.changed();
  }

  setEstado(target: SessionState | BotState, estado: Estado, acao: string, tarefa?: string, ts?: string) {
    const agora = ts || new Date().toISOString();
    const mudouEstado = target.estado !== estado;
    const mudouAcao = target.acao !== acao;
    if (mudouEstado) target.desde = agora;
    target.estado = estado;
    target.acao = acao;
    if (tarefa !== undefined) target.tarefa = tarefa || undefined;
    target.atualizado = agora;
    if (mudouEstado && estado === 'terminou') {
      const hoje = diaSP();
      if (this.stats.data !== hoje) this.stats = emptyStats(hoje);
      this.stats.tarefasConcluidas++;
    }
    if (mudouEstado || mudouAcao) {
      const ev: AgentEvent = { ts: agora, estado, acao };
      if (target.tarefa) ev.tarefa = target.tarefa;
      target.eventos.unshift(ev);
      if (target.eventos.length > MAX_EVENTOS) target.eventos.length = MAX_EVENTOS;
    }
    this.changed();
  }

  addTerminal(s: SessionState, tipo: TerminalLine['tipo'], texto: string, ts?: string) {
    s.terminal.push({ ts: ts || new Date().toISOString(), tipo, texto });
    if (s.terminal.length > MAX_TERMINAL) s.terminal.splice(0, s.terminal.length - MAX_TERMINAL);
    this.changed();
  }

  /** Regras de tempo: quem terminou vai descansar, quem sumiu fica ocioso. */
  tick() {
    const agora = Date.now();
    for (const s of this.sessoes.values()) {
      const meta = this.metaOf(s.id);
      const idle = agora - new Date(s.atualizado).getTime();
      if (meta.encerrada && agora - meta.encerrada > 60_000) {
        this.removeSession(s.id);
        continue;
      }
      if (!meta.vivo && idle > 8 * 3600_000) {
        this.removeSession(s.id);
        continue;
      }
      if (s.pendente) continue;
      if (s.estado === 'terminou' && idle > 10 * 60_000) this.setEstado(s, 'ocioso', 'descansando no convés');
      else if (s.estado === 'erro' && idle > 10 * 60_000) this.setEstado(s, 'ocioso', 'descansando no convés');
      else if ((s.estado === 'trabalhando' || s.estado === 'pensando') && idle > 20 * 60_000) this.setEstado(s, 'ocioso', 'sem sinal faz tempo');
      else if (s.estado === 'esperando_voce' && !meta.vivo && idle > 60 * 60_000) this.setEstado(s, 'ocioso', 'desistiu de esperar');
    }
    for (const b of this.bots.values()) {
      const idle = agora - new Date(b.atualizado).getTime();
      if (b.estado !== 'ocioso' && idle > 30 * 60_000) this.setEstado(b, 'ocioso', 'sem sinal há 30 min');
    }
  }
}

export const store = new Store();
