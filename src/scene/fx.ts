// Gaivotas: as de enfeite voam pelo céu, as mensageiras trazem o jornal
// quando alguém termina uma tarefa.
import { Container, Graphics } from 'pixi.js';
import { OUT, W } from './util.ts';

function desenharGaivota(g: Graphics, asa: number, s = 1) {
  g.clear();
  const a = asa * 14 * s;
  g.moveTo(-22 * s, -a).quadraticCurveTo(-10 * s, -6 * s - a * 0.4, 0, 0).quadraticCurveTo(10 * s, -6 * s - a * 0.4, 22 * s, -a).stroke({ width: 4 * s, color: OUT, cap: 'round', join: 'round' });
  g.ellipse(0, 2 * s, 9 * s, 5 * s).fill({ color: 0xffffff }).stroke({ width: 2.5 * s, color: OUT });
  g.poly([8 * s, 1 * s, 15 * s, 3 * s, 8 * s, 5 * s]).fill({ color: 0xf2a33a });
}

interface Mensageira {
  g: Graphics;
  jornal: Graphics;
  de: { x: number; y: number };
  ate: { x: number; y: number };
  t: number;
  soltou: boolean;
  jornalY: number;
  jornalVida: number;
}

export class Gulls {
  view = new Container();
  private enfeites: { g: Graphics; x: number; y: number; v: number; f: number; s: number }[] = [];
  private mensageiras: Mensageira[] = [];

  constructor() {
    for (let i = 0; i < 3; i++) {
      const g = new Graphics();
      this.view.addChild(g);
      this.enfeites.push({ g, x: Math.random() * W, y: 120 + Math.random() * 220, v: 40 + Math.random() * 30, f: Math.random() * 10, s: 0.55 + Math.random() * 0.25 });
    }
  }

  /** Uma gaivota sai da borda e entrega o jornal no ponto (coordenadas da cena). */
  entregar(ate: { x: number; y: number }) {
    const g = new Graphics();
    const jornal = new Graphics();
    jornal.roundRect(-11, -8, 22, 16, 2).fill({ color: 0xf4f1e6 }).stroke({ width: 2.5, color: OUT });
    for (const y of [-3, 1, 4]) jornal.moveTo(-7, y).lineTo(7, y).stroke({ width: 1.5, color: 0x9aa4b0 });
    jornal.rect(-7, -6, 7, 3).fill({ color: 0xd93a2b });
    this.view.addChild(jornal, g);
    this.mensageiras.push({ g, jornal, de: { x: -80, y: 120 + Math.random() * 120 }, ate, t: 0, soltou: false, jornalY: 0, jornalVida: 0 });
  }

  update(t: number, dt: number) {
    for (const e of this.enfeites) {
      e.x += e.v * dt;
      if (e.x > W + 300) {
        e.x = -300;
        e.y = 100 + Math.random() * 240;
      }
      e.g.position.set(e.x, e.y + Math.sin(t + e.f) * 10);
      desenharGaivota(e.g, Math.sin(t * 7 + e.f), e.s);
    }

    for (const m of this.mensageiras) {
      m.t += dt / 3.2; // 3,2 s de voo até sumir
      const k = Math.min(m.t, 1);
      // vai até o alvo (k 0..0,5) e depois sobe para a direita
      let x: number;
      let y: number;
      if (k < 0.5) {
        const p = k / 0.5;
        x = m.de.x + (m.ate.x - m.de.x) * p;
        y = m.de.y + (m.ate.y - 120 - m.de.y) * p + Math.sin(p * Math.PI) * -60;
      } else {
        const p = (k - 0.5) / 0.5;
        x = m.ate.x + p * 900;
        y = m.ate.y - 120 - p * 380;
      }
      m.g.position.set(x, y);
      desenharGaivota(m.g, Math.sin(t * 14), 1);
      if (!m.soltou && k >= 0.5) {
        m.soltou = true;
        m.jornalY = m.ate.y - 110;
      }
      if (!m.soltou) {
        m.jornal.position.set(x, y + 12);
      } else {
        m.jornalY = Math.min(m.ate.y - 8, m.jornalY + 240 * dt);
        m.jornal.position.set(m.ate.x - 22, m.jornalY);
        m.jornal.rotation = Math.min(0.5, m.jornal.rotation + dt * 2);
        if (m.jornalY >= m.ate.y - 8) m.jornalVida += dt;
        m.jornal.alpha = 1 - Math.max(0, m.jornalVida - 2.5);
      }
    }
    this.mensageiras = this.mensageiras.filter((m) => {
      const fim = m.t >= 1 && m.jornalVida > 3.5;
      if (fim) {
        m.g.destroy();
        m.jornal.destroy();
      }
      return !fim;
    });
  }
}
