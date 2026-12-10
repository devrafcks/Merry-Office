import { Container, Graphics } from 'pixi.js';
import { AGUA, HORIZONTE, lerpColor, W } from './util.ts';

const MAR_TOPO = 0x48b0e6;
const MAR_FUNDO = 0x1b5f9e;

/** Mar de trás: fica atrás do navio. */
export class SeaBack {
  view = new Container();
  private base = new Graphics();
  private ondas = new Graphics();

  constructor() {
    this.view.addChild(this.base, this.ondas);
    const g = this.base;
    const faixas = 20;
    const y0 = HORIZONTE;
    const y1 = 1700;
    for (let i = 0; i < faixas; i++) {
      const t = i / (faixas - 1);
      g.rect(-1400, y0 + ((y1 - y0) * i) / faixas, W + 2800, (y1 - y0) / faixas + 2).fill({ color: lerpColor(MAR_TOPO, MAR_FUNDO, Math.pow(t, 0.7)) });
    }
    g.rect(-1400, HORIZONTE - 1, W + 2800, 4).fill({ color: 0xdff4ff, alpha: 0.7 });
  }

  update(t: number) {
    const g = this.ondas;
    g.clear();
    // tracinhos de onda que andam devagar
    const linhas = [HORIZONTE + 22, HORIZONTE + 55, HORIZONTE + 95, HORIZONTE + 140];
    linhas.forEach((y, i) => {
      const esp = 90 + i * 40;
      const off = (t * (12 + i * 8)) % esp;
      for (let x = -1400 + off + (i % 2) * 40; x < W + 1400; x += esp) {
        const w = 18 + i * 8;
        g.moveTo(x, y).quadraticCurveTo(x + w / 2, y - 4 - i, x + w, y).stroke({ width: 2 + i * 0.6, color: 0xffffff, alpha: 0.35 + i * 0.08, cap: 'round' });
      }
    });
  }
}

/** Mar da frente: cobre o casco do Merry abaixo da linha d'água. */
export class SeaFront {
  view = new Container();
  private agua = new Graphics();
  private brilho = new Graphics();

  constructor() {
    this.view.addChild(this.agua, this.brilho);
  }

  update(t: number) {
    const g = this.agua;
    g.clear();
    const passo = 24;
    g.moveTo(-1400, 1700);
    for (let x = -1400; x <= W + 1400; x += passo) {
      const y = AGUA + Math.sin(x * 0.018 + t * 1.6) * 6 + Math.sin(x * 0.007 - t * 0.9) * 5;
      g.lineTo(x, y);
    }
    g.lineTo(W + 1400, 1700).closePath().fill({ color: 0x2f8fd0, alpha: 0.93 });
    // crista branca
    for (let x = -1400; x <= W + 1400; x += passo) {
      const y = AGUA + Math.sin(x * 0.018 + t * 1.6) * 6 + Math.sin(x * 0.007 - t * 0.9) * 5;
      if (x === -1400) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke({ width: 5, color: 0xeaf8ff, alpha: 0.9 });

    // ondas do primeiro plano
    const b = this.brilho;
    b.clear();
    const linhas = [850, 930, 1010, 1070];
    linhas.forEach((y, i) => {
      const esp = 150 + i * 30;
      const off = (t * (20 + i * 10) * (i % 2 ? -1 : 1)) % esp;
      for (let x = -1400 + off; x < W + 1400; x += esp) {
        const w = 40 + i * 10;
        b.moveTo(x, y).quadraticCurveTo(x + w / 2, y - 8, x + w, y).stroke({ width: 4, color: 0xffffff, alpha: 0.45, cap: 'round' });
      }
    });
  }
}
