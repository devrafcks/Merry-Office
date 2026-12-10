export const OUT = 0x2a1a12; // traço grosso marrom escuro
export const W = 1920;
export const H = 1080;
export const HORIZONTE = 612;
export const AGUA = 792; // linha d'água do Merry

export const hex = (s: string) => parseInt(s.replace('#', ''), 16);

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}

export function shade(c: number, f: number): number {
  return f < 0 ? lerpColor(c, 0x000000, -f) : lerpColor(c, 0xffffff, f);
}

/** Pseudoaleatório estável a partir de uma semente. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 0 de dia, 1 de noite, com transições no amanhecer e no entardecer. */
export function escuridao(hora: number): number {
  if (hora >= 7 && hora <= 17) return 0;
  if (hora > 17 && hora < 19.5) return (hora - 17) / 2.5;
  if (hora >= 5 && hora < 7) return 1 - (hora - 5) / 2;
  return 1;
}
