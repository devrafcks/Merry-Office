import { Container, Graphics } from 'pixi.js';
import { escuridao, H, HORIZONTE, lerpColor, OUT, rng, W } from './util.ts';

// cores do céu (topo, horizonte) ao longo do dia em São Paulo
const CHAVES: [number, number, number][] = [
  [0, 0x0a1230, 0x22325e],
  [4.8, 0x101a42, 0x3a3a6e],
  [5.8, 0x34509a, 0xf2a46e],
  [7.2, 0x2f93ec, 0xbfe7ff],
  [12, 0x2589e6, 0xa8dcff],
  [16.3, 0x3488dc, 0xffd8a0],
  [17.8, 0x55449c, 0xff8a5a],
  [19.2, 0x1a2050, 0x5a3a6e],
  [20.5, 0x0a1230, 0x22325e],
  [24, 0x0a1230, 0x22325e],
];

export function coresDoCeu(hora: number): [number, number] {
  for (let i = 0; i < CHAVES.length - 1; i++) {
    const [h0, t0, b0] = CHAVES[i];
    const [h1, t1, b1] = CHAVES[i + 1];
    if (hora >= h0 && hora <= h1) {
      const t = (hora - h0) / (h1 - h0);
      return [lerpColor(t0, t1, t), lerpColor(b0, b1, t)];
    }
  }
  return [CHAVES[0][1], CHAVES[0][2]];
}

interface Nuvem {
  g: Graphics;
  vel: number;
}

export class Sky {
  view = new Container();
  private grad = new Graphics();
  private gruposEstrelas = [new Graphics(), new Graphics()];
  private raios = new Graphics();
  private astro = new Graphics();
  private ilha = new Graphics();
  private nuvens: Nuvem[] = [];
  private pontos: { x: number; y: number; r: number; f: number }[] = [];
  private hora = 12;

  constructor() {
    this.view.addChild(this.grad, ...this.gruposEstrelas, this.astro, this.raios, this.ilha);
    const r = rng(7);
    for (let i = 0; i < 110; i++) this.pontos.push({ x: r() * (W + 800) - 400, y: r() * (HORIZONTE + 400) - 450, r: 0.8 + r() * 1.8, f: r() * 6 });
    for (let i = 0; i < 6; i++) {
      const g = this.desenharNuvem(r, 0.6 + r() * 0.7);
      g.position.set(r() * (W + 600) - 300, 60 + r() * 330);
      this.view.addChild(g);
      this.nuvens.push({ g, vel: 5 + r() * 12 });
    }
    this.desenharIlha();
    this.desenharEstrelas();
  }

  private desenharNuvem(r: () => number, s: number): Graphics {
    const g = new Graphics();
    const bolhas = 4 + Math.floor(r() * 3);
    const pts: [number, number, number][] = [];
    for (let i = 0; i < bolhas; i++) pts.push([i * 34 * s, -r() * 26 * s, (26 + r() * 22) * s]);
    // sombra
    for (const [x, y, rad] of pts) g.circle(x, y + 8 * s, rad).fill({ color: 0xc9dcef });
    for (const [x, y, rad] of pts) g.circle(x, y, rad).fill({ color: 0xffffff });
    g.rect(-10 * s, 0, bolhas * 34 * s, 22 * s).fill({ color: 0xffffff });
    return g;
  }

  private desenharIlha() {
    const g = this.ilha;
    g.clear();
    // ilha distante com palmeira
    g.moveTo(1520, HORIZONTE + 2).quadraticCurveTo(1620, HORIZONTE - 70, 1760, HORIZONTE + 2).closePath().fill({ color: 0x3f8a5a }).stroke({ width: 3, color: OUT, alpha: 0.5 });
    g.moveTo(1650, HORIZONTE - 40).quadraticCurveTo(1660, HORIZONTE - 90, 1648, HORIZONTE - 120).stroke({ width: 6, color: 0x7a5233, cap: 'round' });
    for (const [dx, dy] of [[-40, 6], [38, 4], [-24, -14], [26, -16], [0, -22]]) {
      g.moveTo(1648, HORIZONTE - 120).quadraticCurveTo(1648 + dx * 0.6, HORIZONTE - 135 + dy, 1648 + dx, HORIZONTE - 112 + dy * 0.3).stroke({ width: 7, color: 0x2f7a46, cap: 'round' });
    }
    // ilhota
    g.moveTo(180, HORIZONTE + 2).quadraticCurveTo(240, HORIZONTE - 30, 320, HORIZONTE + 2).closePath().fill({ color: 0x4f9a6a }).stroke({ width: 3, color: OUT, alpha: 0.4 });
  }

  /** Recalcula as cores conforme a hora de São Paulo. */
  setHora(hora: number) {
    this.hora = hora;
    const [topo, base] = coresDoCeu(hora);
    const g = this.grad;
    g.clear();
    const y0 = -700;
    const y1 = HORIZONTE + 4;
    const faixas = 36;
    for (let i = 0; i < faixas; i++) {
      const t = i / (faixas - 1);
      const y = y0 + ((y1 - y0) * i) / faixas;
      g.rect(-1400, y, W + 2800, (y1 - y0) / faixas + 2).fill({ color: lerpColor(topo, base, Math.pow(t, 1.6)) });
    }
    const esc = escuridao(hora);
    for (const n of this.nuvens) n.g.alpha = 0.95 - esc * 0.6;
    this.ilha.alpha = 1 - esc * 0.4;
    this.desenharAstro();
  }

  /** Estrelas em dois grupos que piscam fora de compasso, desenhadas uma vez. */
  private desenharEstrelas() {
    const [a, b] = this.gruposEstrelas;
    this.pontos.forEach((p, i) => (i % 2 ? a : b).circle(p.x, p.y, p.r).fill({ color: 0xfff7d6 }));
  }

  /** Sol ou lua: redesenha só quando a hora muda; os raios só giram. */
  private desenharAstro() {
    const a = this.astro;
    const r = this.raios;
    a.clear();
    r.clear();
    const h = this.hora;
    const dia = h >= 5.5 && h <= 18.5;
    const prog = dia ? (h - 5.5) / 13 : ((h < 5.5 ? h + 24 : h) - 18.5) / 11;
    const x = 120 + prog * (W - 240);
    const y = HORIZONTE - 40 - Math.sin(Math.PI * prog) * 470;
    if (dia) {
      a.circle(x, y, 95).fill({ color: 0xfff1a8, alpha: 0.25 });
      a.circle(x, y, 62).fill({ color: 0xffe066 }).stroke({ width: 5, color: 0xf2a33a });
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        r.moveTo(Math.cos(ang) * 76, Math.sin(ang) * 76).lineTo(Math.cos(ang) * 96, Math.sin(ang) * 96);
      }
      r.stroke({ width: 6, color: 0xffd23a, cap: 'round' });
      r.position.set(x, y);
    } else {
      a.circle(x, y, 80).fill({ color: 0xdfe8ff, alpha: 0.12 });
      a.circle(x, y, 48).fill({ color: 0xf4f1df }).stroke({ width: 4, color: 0xbdb9a3 });
      a.circle(x + 14, y - 10, 9).fill({ color: 0xd8d3ba });
      a.circle(x - 12, y + 14, 6).fill({ color: 0xd8d3ba });
    }
  }

  update(t: number, dt: number) {
    const esc = escuridao(this.hora);
    const [a, b] = this.gruposEstrelas;
    a.visible = b.visible = esc > 0.05;
    if (a.visible) {
      a.alpha = esc * (0.65 + 0.35 * Math.sin(t * 2));
      b.alpha = esc * (0.65 + 0.35 * Math.sin(t * 2 + 2.1));
    }
    this.raios.rotation = t * 0.15;
    // nuvens andando
    for (const n of this.nuvens) {
      n.g.x += n.vel * dt;
      if (n.g.x > W + 400) n.g.x = -500;
    }
  }


  get altura() {
    return H;
  }
}
