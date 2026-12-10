// Cada projeto do Claude Code vira um barquinho navegando ao lado do Merry.
import { Container, Graphics, Text } from 'pixi.js';
import type { Character } from './character.ts';
import { OUT, shade } from './util.ts';

export const MAX_VISIVEIS = 4;

export class Boat {
  view = new Container();
  crew = new Container();
  private casco = new Graphics();
  private frente = new Graphics();
  private vela = new Graphics();
  private espuma = new Graphics();
  private nomeTxt: Text;
  private extraTxt: Text;
  private fase = Math.random() * 10;
  baseX = 0;
  baseY = 0;
  membros: Character[] = [];

  constructor(public projeto: string, private cor: number) {
    this.nomeTxt = new Text({ text: projeto, style: { fontFamily: 'Baloo 2', fontSize: 17, fontWeight: '800', fill: 0xfdf3d6, stroke: { color: OUT, width: 4 } }, resolution: 2 });
    this.nomeTxt.anchor.set(0.5);
    this.extraTxt = new Text({ text: '', style: { fontFamily: 'Baloo 2', fontSize: 16, fontWeight: '800', fill: 0xffffff, stroke: { color: OUT, width: 4 } }, resolution: 2 });
    this.extraTxt.anchor.set(0.5);
    this.view.addChild(this.espuma, this.vela, this.casco, this.crew, this.frente, this.nomeTxt, this.extraTxt);
    this.desenhar();
    for (let i = 0; i < 6; i++) this.espuma.ellipse(-130 + i * 52, 14, 22, 5).fill({ color: 0xffffff, alpha: 0.55 });
  }

  private desenhar() {
    const largura = 250;
    const meia = largura / 2;
    // mastro e vela com a cor do projeto
    const v = this.vela;
    v.rect(-4, -150, 8, 140).fill({ color: 0x9a6a3a }).stroke({ width: 3, color: OUT });
    v.moveTo(6, -146).quadraticCurveTo(70, -100, 8, -40).closePath().fill({ color: 0xfbf6e8 }).stroke({ width: 3.5, color: OUT, join: 'round' });
    v.moveTo(12, -120).quadraticCurveTo(40, -96, 12, -70).stroke({ width: 7, color: this.cor, alpha: 0.85 });
    v.poly([-4, -150, -34, -142, -4, -134]).fill({ color: this.cor }).stroke({ width: 2.5, color: OUT });

    // parte de trás do casco (os tripulantes ficam entre trás e frente)
    const c = this.casco;
    c.moveTo(-meia, -30).lineTo(meia, -30).lineTo(meia - 8, -22).lineTo(-meia + 8, -22).closePath().fill({ color: shade(0xb07a45, -0.25) }).stroke({ width: 3, color: OUT });

    // frente do casco
    const f = this.frente;
    f.moveTo(-meia - 10, -34)
      .lineTo(meia + 14, -38)
      .quadraticCurveTo(meia - 4, 6, meia - 40, 14)
      .lineTo(-meia + 30, 14)
      .quadraticCurveTo(-meia - 2, 4, -meia - 10, -34)
      .closePath()
      .fill({ color: 0xc58a50 })
      .stroke({ width: 4.5, color: OUT, join: 'round' });
    f.moveTo(-meia - 4, -20).quadraticCurveTo(0, -16, meia + 6, -24).stroke({ width: 2.5, color: 0x9a6a3a });
    f.moveTo(-meia + 8, -2).quadraticCurveTo(0, 2, meia - 12, -6).stroke({ width: 2.5, color: 0x9a6a3a });
    f.rect(-meia - 10, -40, largura + 24, 7).fill({ color: this.cor }).stroke({ width: 3, color: OUT });
    // placa com o nome do projeto
    const w = Math.min(largura - 30, Math.max(90, this.nomeTxt.width + 26));
    f.roundRect(-w / 2, -24, w, 26, 6).fill({ color: 0x5a3420 }).stroke({ width: 3, color: OUT });
    this.nomeTxt.position.set(0, -11);
    if (this.nomeTxt.width > w - 16) this.nomeTxt.scale.set((w - 16) / this.nomeTxt.width);
  }

  /** Coloca os tripulantes sentados no barco. */
  arrumar() {
    const n = Math.min(this.membros.length, MAX_VISIVEIS);
    const posX = n <= 1 ? [-30] : Array.from({ length: n }, (_, i) => -80 + (i * 150) / Math.max(1, n - 1));
    this.membros.forEach((m, i) => {
      const visivel = i < MAX_VISIVEIS;
      m.view.visible = visivel;
      m.ui.visible = visivel;
      if (!visivel) return;
      m.view.position.set(posX[i], -22);
      m.view.scale.set(1.05);
      m.balaoDy = 0;
    });
    const extra = this.membros.length - MAX_VISIVEIS;
    this.extraTxt.text = extra > 0 ? `+${extra}` : '';
    this.extraTxt.position.set(110, -66);
  }

  update(t: number) {
    const ft = t + this.fase;
    this.view.position.set(this.baseX + Math.sin(ft * 0.35) * 10, this.baseY + Math.sin(ft * 1.3) * 4);
    this.view.rotation = Math.sin(ft * 1.1) * 0.03;
    // espuma desenhada uma vez (no construtor); aqui só balança
    this.espuma.x = Math.sin(ft * 2) * 6;
  }

  destroy() {
    this.view.destroy({ children: true });
  }
}
