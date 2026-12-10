// Tipos compartilhados entre o servidor local e o front.

export const ESTADOS = [
  'trabalhando',
  'pensando',
  'esperando_voce',
  'erro',
  'ocioso',
  'terminou',
] as const;

export type Estado = (typeof ESTADOS)[number];

export const ESTADO_LABEL: Record<Estado, string> = {
  trabalhando: 'trabalhando',
  pensando: 'pensando',
  esperando_voce: 'esperando você',
  erro: 'erro',
  ocioso: 'ocioso',
  terminou: 'terminou',
};

export interface AgentEvent {
  ts: string;
  estado: Estado;
  acao: string;
  tarefa?: string;
}

export interface TerminalLine {
  ts: string;
  tipo: 'prompt' | 'tool' | 'resultado' | 'texto' | 'erro' | 'sistema';
  texto: string;
}

export interface PermissionPending {
  id: string;
  tool: string;
  resumo: string;
  criado: string;
  expira: string;
}

/** Um bot do bando (Grok Bot), vindo do Worker bando-status. */
export interface BotState {
  id: string;
  estado: Estado;
  acao: string;
  tarefa?: string;
  desde: string;
  atualizado: string;
  eventos: AgentEvent[];
}

/** Uma sessão do Claude Code. Cada projeto (pasta) vira um barquinho. */
export interface SessionState {
  id: string;
  projeto: string;
  cwd: string;
  nome: string;
  estado: Estado;
  acao: string;
  tarefa?: string;
  desde: string;
  atualizado: string;
  eventos: AgentEvent[];
  terminal: TerminalLine[];
  pendente?: PermissionPending;
  tokensHoje: number;
  custoHoje: number;
  viaHooks: boolean;
}

export interface ModelStats {
  tokens: number;
  custo: number;
}

export interface DayStats {
  data: string;
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
  total: number;
  custo: number;
  porModelo: Record<string, ModelStats>;
  tarefasConcluidas: number;
  sessoesHoje: number;
}

export interface Snapshot {
  bots: BotState[];
  sessoes: SessionState[];
  stats: DayStats;
  bando: { configurado: boolean; online: boolean; erro?: string };
  hooks: { instalados: boolean; ultimoEvento?: string };
  aprovacaoPeloNavegador: boolean;
  agora: string;
}
