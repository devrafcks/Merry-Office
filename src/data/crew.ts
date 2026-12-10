import { configDoBot, type AgentConfig } from '../../agents.config.ts';
import type { AgentEvent, Estado, SessionState, Snapshot } from '../../shared/types.ts';

/** Um personagem na cena: bot do bando ou sessão do Claude Code. */
export interface Crew {
  key: string;
  tipo: 'bot' | 'sessao';
  nome: string;
  funcao: string;
  estado: Estado;
  acao: string;
  tarefa?: string;
  desde: string;
  atualizado: string;
  eventos: AgentEvent[];
  cfg?: AgentConfig;
  sessao?: SessionState;
}

export function buildCrew(s: Snapshot): Crew[] {
  const out: Crew[] = [];
  for (const b of s.bots) {
    const cfg = configDoBot(b.id, b.perfil);
    out.push({ key: `bot:${b.id}`, tipo: 'bot', nome: cfg.nome, funcao: cfg.funcao, estado: b.estado, acao: b.acao, tarefa: b.tarefa, desde: b.desde, atualizado: b.atualizado, eventos: b.eventos, cfg });
  }
  for (const se of s.sessoes) {
    out.push({
      key: `s:${se.id}`,
      tipo: 'sessao',
      nome: se.nome,
      funcao: se.conta && se.conta !== 'principal' ? `Claude Code (conta ${se.conta}) no barco ${se.projeto}` : `Claude Code no barco ${se.projeto}`,
      estado: se.estado,
      acao: se.acao,
      tarefa: se.tarefa,
      desde: se.desde,
      atualizado: se.atualizado,
      eventos: se.eventos,
      sessao: se,
    });
  }
  return out;
}

const PRIORIDADE: Partial<Record<Estado, number>> = { esperando_voce: 0, erro: 1 };

/** Quem precisa de você, do mais urgente (esperando há mais tempo) para o menos. */
export function precisamDeMim(crew: Crew[]): Crew[] {
  return crew
    .filter((c) => c.estado in PRIORIDADE)
    .sort((a, b) => PRIORIDADE[a.estado]! - PRIORIDADE[b.estado]! || a.desde.localeCompare(b.desde));
}

/** Cor estável para cada projeto (bandana dos tripulantes e vela do barco). */
export function corDoProjeto(nome: string): string {
  const cores = ['#e8573a', '#3f8fd9', '#2fa86b', '#c94fb0', '#e8a92a', '#2ab0c9', '#7a5ad9', '#d9473f', '#5aa83a', '#e86a9a'];
  let h = 0;
  for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return cores[h % cores.length];
}
