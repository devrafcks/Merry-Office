import { Container, Graphics } from 'pixi.js';
import { AGUA, HORIZONTE, lerpColor, W } from './util.ts';

const MAR_TOPO = 0x48b0e6;
const MAR_FUNDO = 0x1b5f9e;
const X0 = -1400;
const X1 = W + 1400;

interface Faixa {
  g: Graphics;
  esp: number;
  vel: number;
}

/** Tracinhos de onda desenhados uma vez; a animação só desliza a faixa. */
function faixaDeTracos(y: number, esp: number, w: number, curva: number, largura: number, alpha: number, deslocInicial = 0): Graphics {
  const g = new Graphics();
  for (let x = X0 - esp * 2 + deslocInicial; x < X1 + esp; x += esp) {
    g.moveTo(x, y).quadraticCurveTo(x + w / 2, y - curva, x + w, y);
  }
  g.stroke({ width: largura, color: 0xffffff, alpha, cap: 'round' });
  return g;
}

/** Mar de trás: fica atrás do navio. */
export class SeaBack {
  view = new Container();
  private faixas: Faixa[] = [];

  constructor() {
    const g = new Graphics();
    const n = 20;
    const y0 = HORIZONTE;
    const y1 = 1700;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      g.rect(X0, y0 + ((y1 - y0) * i) / n, X1 - X0, (y1 - y0) / n + 2).fill({ color: lerpColor(MAR_TOPO, MAR_FUNDO, Math.pow(t, 0.7)) });
    }
    g.rect(X0, HORIZONTE - 1, X1 - X0, 4).fill({ color: 0xdff4ff, alpha: 0.7 });
    this.view.addChild(g);

    [HORIZONTE + 22, HORIZONTE + 55, HORIZONTE + 95, HORIZONTE + 140].forEach((y, i) => {
      const esp = 90 + i * 40;
      const f = faixaDeTracos(y, esp, 18 + i * 8, 4 + i, 2 + i * 0.6, 0.35 + i * 0.08, (i % 2) * 40);
      this.view.addChild(f);
      this.faixas.push({ g: f, esp, vel: 12 + i * 8 });
    });
  }

  update(t: number) {
    for (const f of this.faixas) f.g.x = (t * f.vel) % f.esp;
  }
}

/** Mar da frente: cobre o casco do Merry abaixo da linha d'água. */
export class SeaFront {
  view = new Container();
  private agua = new Graphics();
  private faixas: Faixa[] = [];
  /** o desenho da água se repete a cada PERIODO px, então dá para deslizar sem emenda */
  private static PERIODO = 1050;

  constructor() {
    const P = SeaFront.PERIODO;
    const onda = (x: number) => AGUA + Math.sin((x * Math.PI * 2) / 350) * 6 + Math.sin((x * Math.PI * 2) / P + 1) * 5;
    const g = this.agua;
    const ini = X0 - P;
    const pts: number[] = [];
    for (let x = ini; x <= X1 + P; x += 21) pts.push(x, onda(x));
    g.poly([...pts, X1 + P, 1700, ini, 1700]).fill({ color: 0x2f8fd0, alpha: 0.93 });
    g.poly(pts, false).stroke({ width: 5, color: 0xeaf8ff, alpha: 0.9, join: 'round' });
    this.view.addChild(g);

    [850, 930, 1010, 1070].forEach((y, i) => {
      const esp = 150 + i * 30;
      const f = faixaDeTracos(y, esp, 40 + i * 10, 8, 4, 0.45);
      this.view.addChild(f);
      this.faixas.push({ g: f, esp, vel: (20 + i * 10) * (i % 2 ? -1 : 1) });
    });
  }

  update(t: number) {
    const P = SeaFront.PERIODO;
    this.agua.x = -((t * 38) % P);
    this.agua.y = Math.sin(t * 0.9) * 2;
    for (const f of this.faixas) f.g.x = (t * f.vel) % f.esp;
  }
}
