export const TZ = 'America/Sao_Paulo';

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

/** Data de hoje (ou de `d`) em São Paulo, no formato AAAA-MM-DD. */
export function diaSP(d: Date = new Date()): string {
  return dateFmt.format(d);
}

/** Hora decimal em São Paulo (ex.: 18,5 = 18h30). */
export function horaSP(d: Date = new Date()): number {
  const [h, m] = hourFmt.format(d).split(':').map(Number);
  return (h % 24) + m / 60;
}

export function trunc(s: string, n: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

/** "há 3 min", "há 2 h", "agora" */
export function haQuanto(iso: string, agora = Date.now()): string {
  const s = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 1000));
  if (s < 10) return 'agora';
  if (s < 60) return `há ${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
  return `há ${Math.floor(h / 24)} d`;
}
