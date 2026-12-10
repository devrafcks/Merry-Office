import { ESTADO_LABEL, type Estado } from '../../shared/types.ts';
import { diaSP, haQuanto } from '../../shared/time.ts';

const TZ = 'America/Sao_Paulo';

export function fmtHora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
}

export function fmtHoraSeg(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ });
}

/** "09:57", "ontem 22:10" ou "08/12 22:10" (horário de Brasília). */
export function fmtDiaHora(iso: string, agora = Date.now()): string {
  const d = new Date(iso);
  const hora = fmtHora(iso);
  const dia = diaSP(d);
  if (dia === diaSP(new Date(agora))) return hora;
  if (dia === diaSP(new Date(agora - 86_400_000))) return `ontem ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: TZ })} ${hora}`;
}

/** "há 5 min · 09:57" (ou "agora · 09:57") com o dia quando não for hoje. */
export function fmtQuando(iso: string, agora = Date.now()): string {
  return `${haQuanto(iso, agora)} · ${fmtDiaHora(iso, agora)}`;
}

/** "5 min", "2 h 10 min" (duração sem o "há"). */
export function fmtDuracao(iso: string, agora = Date.now()): string {
  return haQuanto(iso, agora).replace(/^há /, '');
}

/** "..." (quem está pensando) vira texto de verdade fora do balão. */
export function acaoLegivel(acao: string | undefined, estado: Estado): string {
  if (!acao || /^\.+$/.test(acao.trim())) return estado === 'pensando' ? 'pensando no próximo passo' : ESTADO_LABEL[estado];
  return acao;
}

export function Selo({ estado }: { estado: Estado }) {
  return (
    <span className="selo" style={{ background: `var(--${estado})` }}>
      {ESTADO_LABEL[estado]}
    </span>
  );
}

export function iniciais(nome: string): string {
  const p = nome.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
  return ((p[0]?.[0] ?? '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
