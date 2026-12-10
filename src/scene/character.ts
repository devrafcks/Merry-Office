// Personagem chibi desenhado em código, com acessório próprio e estados animados.
import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { Acessorio } from '../../agents.config.ts';
import type { Estado } from '../../shared/types.ts';
import { OUT, shade } from './util.ts';

export interface Visual {
  cor: number;
  cabelo: number;
  pele: number;
  cabeloLongo?: boolean;
  acessorio: Acessorio | 'bandana';
}

const PELES = [0xffdcb8, 0xf3c193, 0xd9a06a, 0xa86d44];
export const peleDe = (h: number) => PELES[Math.abs(h) % PELES.length];

interface Particula {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  max: number;
  r: number;
  cor: number;
}


export class Character {
  view = new Container();
  /** balão e nome ficam numa camada de interface separada (sempre por cima) */
  ui = new Container();
  estado: Estado = 'ocioso';
  acao = '';
  nome: string;
  /** deslocamento extra do balão, para barcos cheios não sobreporem */
  balaoDy = 0;
  /** largura atual do balão (0 quando escondido) */
  larguraBalao = 0;

  private corpo = new Container();
  private cabeca = new Container();
  private bracoE = new Container();
  private bracoD = new Container();
  private olhosAbertos = new Graphics();
  private olhosFechados = new Graphics();
  private olhosPreocupados = new Graphics();
  private boca = new Graphics();
  private anel = new Graphics();
  private laptop = new Graphics();
  private placa = new Graphics();
  private caneca = new Graphics();
  private itemD = new Container();
  private itemE = new Container();
  private denDen = new Container();
  private tempestade = new Graphics();
  private vara = new Graphics();
  private fx = new Graphics();
  private zs: Text[] = [];
  private balao = new Container();
  private balaoBg = new Graphics();
  private balaoTxt: Text;
  private etiqueta = new Container();
  private particulas: Particula[] = [];
  private fase = Math.random() * 10;
  private piscar = 2 + Math.random() * 3;
  private proxParticula = 0;
  private selecionado = false;
  private hover = false;

  constructor(
    public key: string,
    nome: string,
    private visual: Visual,
    private opts: { pescador?: boolean; onTap?: (key: string) => void } = {},
  ) {
    this.nome = nome;
    this.view.addChild(this.anel, this.vara, this.corpo, this.denDen, this.tempestade, this.fx);
    this.desenharCorpo();
    this.desenharDenDen();
    for (let i = 0; i < 3; i++) {
      const z = new Text({ text: 'z', style: { fontFamily: 'Baloo 2', fontSize: 18, fontWeight: '800', fill: 0xffffff, stroke: { color: OUT, width: 4 } }, resolution: 2 });
      z.anchor.set(0.5);
      this.zs.push(z);
      this.view.addChild(z);
    }

    // balão de fala
    this.balaoTxt = new Text({ text: '', style: { fontFamily: 'Nunito', fontSize: 14, fontWeight: '800', fill: OUT }, resolution: 2 });
    this.balaoTxt.anchor.set(0.5);
    this.balao.addChild(this.balaoBg, this.balaoTxt);
    this.ui.addChild(this.balao);

    // etiqueta com o nome
    const t = new Text({ text: nome, style: { fontFamily: 'Nunito', fontSize: 12, fontWeight: '800', fill: 0xffffff }, resolution: 2 });
    t.anchor.set(0.5);
    const bg = new Graphics();
    bg.roundRect(-t.width / 2 - 7, -9, t.width + 14, 18, 9).fill({ color: OUT, alpha: 0.78 });
    this.etiqueta.addChild(bg, t);
    this.ui.addChild(this.etiqueta);

    this.view.eventMode = 'static';
    this.view.cursor = 'pointer';
    this.view.hitArea = new Rectangle(-28, -84, 56, 90);
    this.view.on('pointertap', () => this.opts.onTap?.(this.key));
    this.view.on('pointerover', () => (this.hover = true));
    this.view.on('pointerout', () => (this.hover = false));
    this.setEstado('ocioso', '');
  }

  // ---------- desenho ----------

  private desenharCorpo() {
    const v = this.visual;
    const g = new Graphics();
    // sombra
    g.ellipse(0, 0, 20, 5).fill({ color: 0x000000, alpha: 0.22 });
    // pernas e sapatos
    g.roundRect(-10, -14, 8, 13, 3).fill({ color: 0x2f3a55 }).stroke({ width: 3, color: OUT });
    g.roundRect(2, -14, 8, 13, 3).fill({ color: 0x2f3a55 }).stroke({ width: 3, color: OUT });
    g.ellipse(-7, -1, 7, 4).fill({ color: 0x3a2a1a }).stroke({ width: 2.5, color: OUT });
    g.ellipse(7, -1, 7, 4).fill({ color: 0x3a2a1a }).stroke({ width: 2.5, color: OUT });
    this.corpo.addChild(g);

    // cabelo comprido fica atrás do corpo
    if (v.cabeloLongo) {
      const c = new Graphics();
      c.roundRect(-22, -62, 44, 40, 14).fill({ color: v.cabelo }).stroke({ width: 3, color: OUT });
      this.corpo.addChild(c);
    }

    // tronco
    const tronco = new Graphics();
    tronco.roundRect(-15, -38, 30, 27, 10).fill({ color: v.cor }).stroke({ width: 3.5, color: OUT });
    tronco.moveTo(-6, -38).lineTo(0, -31).lineTo(6, -38).stroke({ width: 2.5, color: shade(v.cor, -0.3) });
    if (v.acessorio === 'colar_contas') {
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.15 + (i / 6) * 0.7);
        tronco.circle(Math.cos(a) * 12, -38 + Math.sin(a) * 9, 3).fill({ color: i % 2 ? 0xd93a2b : 0x8a4b2a }).stroke({ width: 1.5, color: OUT });
      }
    }
    if (v.acessorio === 'tres_espadas') {
      // bainhas na cintura
      [[0xffffff, -0.5], [0x1d1d24, -0.35], [0xd93a2b, -0.2]].forEach(([cor, rot], i) => {
        const s = new Graphics();
        s.roundRect(-3, -4, 6, 34, 3).fill({ color: 0x3a2a1a }).stroke({ width: 2, color: OUT });
        s.roundRect(-4, -14, 8, 11, 2).fill({ color: cor }).stroke({ width: 2, color: OUT });
        s.rect(-6, -4, 12, 3).fill({ color: 0xc9a227 });
        s.position.set(-17 + i * 3, -26);
        s.rotation = rot;
        this.corpo.addChild(s);
      });
    }
    this.corpo.addChild(tronco);

    // braços (com pivô no ombro)
    for (const [braco, x] of [[this.bracoE, -15], [this.bracoD, 15]] as const) {
      const b = new Graphics();
      b.roundRect(-4.5, -2, 9, 19, 4.5).fill({ color: v.cor }).stroke({ width: 3, color: OUT });
      b.circle(0, 19, 5).fill({ color: v.pele }).stroke({ width: 2.5, color: OUT });
      braco.addChild(b);
      braco.position.set(x, -33);
      this.corpo.addChild(braco);
    }
    this.bracoD.addChild(this.itemD, this.placa, this.caneca);
    this.bracoE.addChild(this.itemE);
    this.itemD.position.set(0, 20);
    this.itemE.position.set(0, 20);
    this.placa.position.set(0, 20);
    this.caneca.position.set(0, 20);
    this.desenharItens();

    // laptop na frente do corpo
    this.laptop.roundRect(-16, -18, 32, 4, 2).fill({ color: 0x9aa4b0 }).stroke({ width: 2.5, color: OUT });
    this.laptop.poly([-14, -18, 14, -18, 11, -36, -11, -36]).fill({ color: 0x3a4250 }).stroke({ width: 2.5, color: OUT });
    this.laptop.poly([-11, -20, 11, -20, 9, -33, -9, -33]).fill({ color: 0x7fe0ff });
    this.corpo.addChild(this.laptop);

    // cabeça
    this.cabeca.position.set(0, -55);
    const rosto = new Graphics();
    rosto.circle(0, 0, 21).fill({ color: v.pele }).stroke({ width: 3.5, color: OUT });
    rosto.ellipse(-12, 7, 4.5, 2.5).fill({ color: 0xff8a8a, alpha: 0.55 });
    rosto.ellipse(12, 7, 4.5, 2.5).fill({ color: 0xff8a8a, alpha: 0.55 });
    this.cabeca.addChild(rosto);

    this.olhosAbertos.ellipse(-7, 1, 3.2, 4).fill({ color: OUT }).ellipse(7, 1, 3.2, 4).fill({ color: OUT });
    this.olhosAbertos.circle(-6, -0.5, 1.2).fill({ color: 0xffffff }).circle(8, -0.5, 1.2).fill({ color: 0xffffff });
    this.olhosFechados.moveTo(-10, 2).quadraticCurveTo(-7, 5, -4, 2).moveTo(4, 2).quadraticCurveTo(7, 5, 10, 2).stroke({ width: 2.5, color: OUT, cap: 'round' });
    this.olhosPreocupados.ellipse(-7, 2, 3, 3.5).fill({ color: OUT }).ellipse(7, 2, 3, 3.5).fill({ color: OUT });
    this.olhosPreocupados.moveTo(-11, -6).lineTo(-3, -3).moveTo(3, -3).lineTo(11, -6).stroke({ width: 2.5, color: OUT, cap: 'round' });
    this.cabeca.addChild(this.olhosAbertos, this.olhosFechados, this.olhosPreocupados, this.boca);
    this.desenharCabelo();
    this.desenharAcessorioCabeca();
    this.corpo.addChild(this.cabeca);
  }

  private desenharCabelo() {
    const v = this.visual;
    const g = new Graphics();
    if (v.acessorio === 'oculos_escuros') {
      // topete
      g.moveTo(-20, -4).bezierCurveTo(-22, -30, 10, -40, 30, -26).quadraticCurveTo(14, -22, 18, -10).lineTo(10, -8).lineTo(2, -12).lineTo(-6, -7).lineTo(-14, -10).closePath();
    } else {
      g.moveTo(-21, 2).bezierCurveTo(-25, -30, 25, -30, 21, 2).lineTo(15, -7).lineTo(10, -1).lineTo(4, -10).lineTo(-2, -3).lineTo(-8, -10).lineTo(-13, -3).lineTo(-17, -8).closePath();
    }
    g.fill({ color: v.cabelo }).stroke({ width: 3, color: OUT, join: 'round' });
    if (v.cabeloLongo) {
      g.roundRect(-24, -6, 8, 26, 4).fill({ color: v.cabelo }).stroke({ width: 3, color: OUT });
      g.roundRect(16, -6, 8, 26, 4).fill({ color: v.cabelo }).stroke({ width: 3, color: OUT });
    }
    this.cabeca.addChild(g);
  }

  private desenharAcessorioCabeca() {
    const v = this.visual;
    const g = new Graphics();
    switch (v.acessorio) {
      case 'chapeu_palha':
        g.ellipse(0, -14, 33, 8).fill({ color: 0xf2c94c }).stroke({ width: 3, color: OUT });
        g.moveTo(-18, -15).bezierCurveTo(-18, -40, 18, -40, 18, -15).closePath().fill({ color: 0xf2c94c }).stroke({ width: 3, color: OUT });
        g.rect(-18, -22, 36, 6).fill({ color: 0xd93a2b }).stroke({ width: 2, color: OUT });
        g.moveTo(5, 9).lineTo(10, 11).stroke({ width: 2, color: OUT }); // cicatriz
        break;
      case 'tres_espadas':
        g.roundRect(-22, -12, 44, 8, 3).fill({ color: 0x2f5a2f }).stroke({ width: 2.5, color: OUT });
        g.poly([20, -10, 30, -16, 28, -4]).fill({ color: 0x2f5a2f }).stroke({ width: 2, color: OUT });
        break;
      case 'pirulito':
        g.moveTo(5, 10).lineTo(16, 15).stroke({ width: 2.5, color: 0xffffff });
        g.circle(19, 16, 6).fill({ color: 0xff6ab0 }).stroke({ width: 2.5, color: OUT });
        g.moveTo(19 + 3 * Math.cos(0), 16 + 3 * Math.sin(0)).arc(19, 16, 3, 0, Math.PI * 1.5).stroke({ width: 1.5, color: 0xffffff });
        g.moveTo(-12, -4).quadraticCurveTo(-6, -8, -2, -4).stroke({ width: 2, color: OUT }); // sobrancelha enrolada
        break;
      case 'oculos_cientista':
        g.moveTo(-21, -2).lineTo(21, -2).stroke({ width: 3, color: OUT });
        g.circle(-8, 1, 7.5).fill({ color: 0xbfefff, alpha: 0.55 }).stroke({ width: 3, color: 0x9aa4b0 });
        g.circle(8, 1, 7.5).fill({ color: 0xbfefff, alpha: 0.55 }).stroke({ width: 3, color: 0x9aa4b0 });
        g.moveTo(-14, -18).quadraticCurveTo(0, -36, 14, -18).stroke({ width: 4, color: v.cabelo }); // cabeção de gênio
        break;
      case 'tangerina':
        g.circle(15, -16, 6).fill({ color: 0xf28a2e }).stroke({ width: 2.5, color: OUT });
        g.ellipse(19, -22, 4, 2).fill({ color: 0x3f9a4a });
        break;
      case 'jornal':
        g.poly([-20, -12, 0, -38, 20, -12]).fill({ color: 0xf4f1e6 }).stroke({ width: 3, color: OUT, join: 'round' });
        for (const y of [-18, -24]) g.moveTo(-10 + (y + 18) * -0.4, y).lineTo(10 - (y + 18) * -0.4, y).stroke({ width: 1.5, color: 0x9aa4b0 });
        break;
      case 'oculos_escuros':
        g.roundRect(-14, -3, 12, 8, 3).fill({ color: 0x1d1d24 }).stroke({ width: 2, color: OUT });
        g.roundRect(2, -3, 12, 8, 3).fill({ color: 0x1d1d24 }).stroke({ width: 2, color: OUT });
        g.moveTo(-2, 0).lineTo(2, 0).stroke({ width: 2, color: OUT });
        break;
      case 'boina':
        g.ellipse(-3, -17, 22, 9).fill({ color: 0x8a2a5a }).stroke({ width: 3, color: OUT });
        g.rect(-4, -29, 3, 5).fill({ color: OUT });
        break;
      case 'gorro_pelucia':
        g.moveTo(-20, -8).bezierCurveTo(-22, -40, 22, -40, 20, -8).closePath().fill({ color: 0xffffff }).stroke({ width: 3, color: OUT });
        for (const [x, y] of [[-8, -24], [6, -28], [12, -16], [-14, -14]]) g.circle(x, y, 3).fill({ color: 0x5a3a22 });
        for (let i = 0; i < 7; i++) g.circle(-18 + i * 6, -8, 4).fill({ color: 0xffffff }).stroke({ width: 2, color: OUT });
        break;
      case 'prancheta':
        g.moveTo(0 + 23 * Math.cos(Math.PI * 1.05), 0 + 23 * Math.sin(Math.PI * 1.05)).arc(0, 0, 23, Math.PI * 1.05, Math.PI * 1.95).stroke({ width: 3, color: OUT });
        g.moveTo(22, 2).quadraticCurveTo(20, 14, 9, 14).stroke({ width: 2.5, color: OUT });
        g.circle(8, 14, 2.5).fill({ color: OUT });
        g.roundRect(18, -6, 8, 12, 3).fill({ color: 0x3a3a44 });
        break;
      case 'luneta':
        g.moveTo(-14, -6).lineTo(-4, -8).stroke({ width: 3, color: OUT }); // sobrancelha séria
        g.moveTo(4, -8).lineTo(14, -6).stroke({ width: 3, color: OUT });
        break;
      case 'bandana':
        g.moveTo(-21, -6).quadraticCurveTo(0, -30, 21, -6).quadraticCurveTo(0, -14, -21, -6).closePath().fill({ color: v.cor }).stroke({ width: 3, color: OUT });
        g.poly([19, -8, 30, -2, 26, -12]).fill({ color: v.cor }).stroke({ width: 2, color: OUT });
        break;
    }
    this.cabeca.addChild(g);
  }

  private desenharItens() {
    const v = this.visual;
    const d = new Graphics();
    const e = new Graphics();
    if (v.acessorio === 'megafone') {
      d.poly([-3, 0, 3, 0, 9, 16, -9, 16]).fill({ color: 0xf2c230 }).stroke({ width: 2.5, color: OUT });
    } else if (v.acessorio === 'luneta') {
      d.roundRect(-4, -2, 8, 24, 3).fill({ color: 0xc9a227 }).stroke({ width: 2.5, color: OUT });
      d.rect(-5, 14, 10, 4).fill({ color: 0x8a6a1a });
    } else if (v.acessorio === 'livro') {
      e.roundRect(-9, -2, 18, 22, 2).fill({ color: 0x6b3fa0 }).stroke({ width: 2.5, color: OUT });
      e.rect(-6, 2, 12, 2).fill({ color: 0xf2c230 });
    } else if (v.acessorio === 'prancheta') {
      e.roundRect(-9, -2, 18, 24, 2).fill({ color: 0xa86a3a }).stroke({ width: 2.5, color: OUT });
      e.rect(-6, 3, 12, 16).fill({ color: 0xffffff });
      e.rect(-3, -4, 6, 4).fill({ color: 0x9aa4b0 });
    }
    this.itemD.addChild(d);
    this.itemE.addChild(e);

    // placa de "!" (esperando você)
    this.placa.rect(-1.5, -30, 3, 30).fill({ color: 0x7a4a2a });
    this.placa.roundRect(-13, -54, 26, 28, 4).fill({ color: 0xffffff }).stroke({ width: 3, color: OUT });
    this.placa.roundRect(-2.5, -50, 5, 14, 2).fill({ color: 0xd93a2b });
    this.placa.circle(0, -32, 2.8).fill({ color: 0xd93a2b });

    // caneca (terminou)
    this.caneca.roundRect(-8, -20, 16, 20, 3).fill({ color: 0xf2b84a }).stroke({ width: 2.5, color: OUT });
    this.caneca.moveTo(8 + 5 * Math.cos(-Math.PI / 2), -10 + 5 * Math.sin(-Math.PI / 2)).arc(8, -10, 5, -Math.PI / 2, Math.PI / 2).stroke({ width: 2.5, color: OUT });
    for (const x of [-6, 0, 6]) this.caneca.circle(x, -21, 4.5).fill({ color: 0xffffff }).stroke({ width: 1.5, color: OUT });

  }

  private desenharDenDen() {
    const g = new Graphics();
    // caracol-telefone
    g.roundRect(-16, -8, 32, 9, 4).fill({ color: 0x9ad06a }).stroke({ width: 2.5, color: OUT });
    g.moveTo(10, -7).lineTo(14, -20).moveTo(14, -7).lineTo(18, -19).stroke({ width: 2, color: OUT });
    g.circle(14, -21, 2.5).fill({ color: OUT });
    g.circle(18, -20, 2.5).fill({ color: OUT });
    g.circle(-3, -14, 10).fill({ color: 0xe8a04a }).stroke({ width: 2.5, color: OUT });
    g.moveTo(-3 + 5 * Math.cos(0), -14 + 5 * Math.sin(0)).arc(-3, -14, 5, 0, Math.PI * 1.6).stroke({ width: 2, color: 0x9a5a1a });
    g.roundRect(-13, -28, 20, 5, 2.5).fill({ color: 0x1d1d24 }).stroke({ width: 2, color: OUT });
    this.denDen.addChild(g);
    this.denDen.position.set(32, 0);
  }

  // ---------- estado ----------

  setEstado(estado: Estado, acao: string) {
    const mudou = estado !== this.estado || acao !== this.acao;
    this.estado = estado;
    this.acao = acao;
    if (mudou) this.redesenharBalao();
  }

  setSelected(b: boolean) {
    this.selecionado = b;
  }

  private redesenharBalao() {
    const e = this.estado;
    const g = this.balaoBg;
    g.clear();
    if (e === 'ocioso') {
      this.balao.visible = false;
      this.larguraBalao = 0;
      return;
    }
    this.balao.visible = true;
    let txt = this.acao || '...';
    if (e === 'pensando') txt = '...';
    if (txt.length > 26) txt = txt.slice(0, 25) + '…';
    if (e === 'esperando_voce') txt = `! ${txt}`;
    this.balaoTxt.text = txt;
    const w = Math.max(40, this.balaoTxt.width + 22);
    this.larguraBalao = w;
    const h = 28;
    const cores: Record<string, [number, number]> = {
      trabalhando: [0xffffff, OUT],
      pensando: [0xffffff, OUT],
      esperando_voce: [0xffe4d6, 0xd93a2b],
      erro: [0xdfe4ee, 0x4a5568],
      terminou: [0xe6ffe0, 0x2f8a3a],
    };
    const [bg, borda] = cores[e] ?? [0xffffff, OUT];
    if (e === 'pensando') {
      // balão de pensamento com bolinhas
      g.roundRect(-w / 2, -h, w, h, 14).fill({ color: bg }).stroke({ width: 3, color: borda });
      g.circle(-6, 7, 5).fill({ color: bg }).stroke({ width: 2.5, color: borda });
      g.circle(-11, 16, 3).fill({ color: bg }).stroke({ width: 2, color: borda });
    } else {
      g.roundRect(-w / 2, -h, w, h, 10).fill({ color: bg }).stroke({ width: 3, color: borda });
      g.poly([-7, -1.5, 7, -1.5, 0, 10]).fill({ color: bg });
      g.moveTo(-7, 0).lineTo(0, 10).lineTo(7, 0).stroke({ width: 3, color: borda, join: 'round' });
    }
    this.balaoTxt.position.set(0, -h / 2);
    this.balaoTxt.style.fill = e === 'esperando_voce' ? 0xb02a1e : OUT;
  }

  /** Ponto (no próprio personagem) onde o balão se apoia. */
  get pontoBalao() {
    return { x: 0, y: -96 - (this.estado === 'erro' ? 34 : 0) + this.balaoDy };
  }

  // ---------- animação ----------

  update(t: number, dt: number) {
    const e = this.estado;
    const ft = t + this.fase;
    this.corpo.position.set(0, 0);
    this.corpo.scale.set(1, 1 + Math.sin(ft * 2.2) * 0.015);
    this.cabeca.rotation = 0;
    this.corpo.rotation = 0;

    // piscar
    this.piscar -= dt;
    const piscando = this.piscar < 0.12;
    if (this.piscar < 0) this.piscar = 2.5 + Math.random() * 3;

    const dormindo = e === 'ocioso';
    this.olhosAbertos.visible = !dormindo && e !== 'erro' && !piscando;
    this.olhosFechados.visible = dormindo || (piscando && e !== 'erro');
    this.olhosPreocupados.visible = e === 'erro';

    // boca
    const b = this.boca;
    b.clear();
    if (e === 'terminou') b.moveTo(-6, 8).quadraticCurveTo(0, 18, 6, 8).closePath().fill({ color: 0x9a2a2a }).stroke({ width: 2.5, color: OUT });
    else if (e === 'erro') b.moveTo(-6, 12).quadraticCurveTo(-3, 9, 0, 12).quadraticCurveTo(3, 15, 6, 12).stroke({ width: 2.5, color: OUT });
    else if (e === 'pensando') b.circle(3, 11, 2.5).stroke({ width: 2.2, color: OUT });
    else if (e === 'esperando_voce') b.ellipse(0, 11, 3.5, 4).fill({ color: 0x9a2a2a }).stroke({ width: 2, color: OUT });
    else if (dormindo) b.moveTo(-3, 11).quadraticCurveTo(0, 13, 3, 11).stroke({ width: 2, color: OUT });
    else b.moveTo(-5, 9).quadraticCurveTo(0, 14, 5, 9).stroke({ width: 2.5, color: OUT, cap: 'round' });

    // braços e objetos por estado
    this.laptop.visible = e === 'trabalhando';
    this.placa.visible = e === 'esperando_voce';
    this.caneca.visible = e === 'terminou';
    this.itemD.visible = e !== 'esperando_voce' && e !== 'terminou';
    this.denDen.visible = e === 'esperando_voce';
    this.tempestade.visible = e === 'erro';
    this.vara.visible = dormindo && !!this.opts.pescador;
    for (const z of this.zs) z.visible = dormindo && !this.opts.pescador;

    let rE = 0.12;
    let rD = -0.12;
    switch (e) {
      case 'trabalhando': {
        rE = -0.55 + Math.sin(ft * 16) * 0.22;
        rD = 0.55 + Math.sin(ft * 16 + Math.PI) * 0.22;
        break;
      }
      case 'pensando': {
        this.cabeca.rotation = Math.sin(ft * 1.4) * 0.09;
        rD = 2.3; // mão no queixo
        rE = 0.15;
        break;
      }
      case 'esperando_voce': {
        rD = -2.75 + Math.sin(ft * 7) * 0.18;
        rE = 0.2;
        this.corpo.position.y = -Math.abs(Math.sin(ft * 3.5)) * 3;
        const toque = (ft % 1.4) < 0.7;
        this.denDen.rotation = toque ? Math.sin(ft * 60) * 0.12 : 0;
        break;
      }
      case 'erro': {
        rE = 0.35;
        rD = -0.35;
        this.corpo.position.x = Math.sin(ft * 40) * 0.8;
        break;
      }
      case 'ocioso': {
        this.cabeca.rotation = 0.12 + Math.sin(ft * 0.8) * 0.04;
        if (this.opts.pescador) rD = -1.0;
        break;
      }
      case 'terminou': {
        rE = 2.6 + Math.sin(ft * 6) * 0.15;
        rD = -2.6 - Math.sin(ft * 6) * 0.15;
        this.corpo.position.y = -Math.abs(Math.sin(ft * 5)) * 7;
        break;
      }
    }
    this.bracoE.rotation = rE;
    this.bracoD.rotation = rD;
    this.placa.rotation = -rD;
    this.caneca.rotation = -rD;

    this.desenharEfeitos(ft, dt);
    this.posicionarUi();
  }

  private desenharEfeitos(ft: number, dt: number) {
    const e = this.estado;
    const g = this.fx;
    g.clear();

    // anel de seleção
    const a = this.anel;
    a.clear();
    if (this.selecionado || this.hover) {
      const p = 1 + Math.sin(ft * 5) * 0.08;
      a.ellipse(0, 0, 30 * p, 9 * p).stroke({ width: 4, color: this.selecionado ? 0xffd23a : 0xffffff, alpha: this.selecionado ? 1 : 0.6 });
    }

    // novas partículas
    this.proxParticula -= dt;
    if (this.proxParticula <= 0) {
      if (e === 'trabalhando') {
        this.particulas.push({ x: (Math.random() - 0.5) * 10 + 6, y: -40, vx: (Math.random() - 0.5) * 8, vy: -26, vida: 0, max: 1.4, r: 3, cor: 0xffffff });
        this.proxParticula = 0.28;
      } else if (e === 'terminou') {
        const cores = [0xffd23a, 0xff6ab0, 0x5ad0ff, 0x7ae05a];
        this.particulas.push({ x: (Math.random() - 0.5) * 50, y: -90, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 30, vida: 0, max: 1.3, r: 3, cor: cores[Math.floor(Math.random() * cores.length)] });
        this.proxParticula = 0.12;
      } else if (e === 'erro') {
        this.particulas.push({ x: (Math.random() - 0.5) * 44, y: -116, vx: 0, vy: 160, vida: 0, max: 0.45, r: 1, cor: 0x7fc4ff });
        this.proxParticula = 0.05;
      } else {
        this.proxParticula = 0.3;
      }
    }
    for (const p of this.particulas) {
      p.vida += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.vida / p.max;
      if (e === 'terminou' || p.cor !== 0xffffff) p.vy += 60 * dt;
      if (p.r === 1) g.moveTo(p.x, p.y).lineTo(p.x - 1, p.y + 7).stroke({ width: 2, color: p.cor, alpha: 1 - k });
      else if (p.cor === 0xffffff) g.circle(p.x, p.y, p.r + k * 7).fill({ color: 0xffffff, alpha: 0.75 * (1 - k) });
      else g.star(p.x, p.y, 5, 4, 2).fill({ color: p.cor, alpha: 1 - k });
    }
    this.particulas = this.particulas.filter((p) => p.vida < p.max);

    // anéis do den den mushi tocando
    if (e === 'esperando_voce' && ft % 1.4 < 0.7) {
      for (let i = 0; i < 2; i++) {
        const r = 10 + i * 7 + ((ft * 30) % 7);
        g.moveTo(46 + r * Math.cos(-0.9), -18 + r * Math.sin(-0.9)).arc(46, -18, r, -0.9, 0.3).stroke({ width: 2.5, color: 0xd93a2b, alpha: 0.8 - i * 0.3 });
      }
    }

    // nuvem de tempestade
    const tp = this.tempestade;
    tp.clear();
    if (e === 'erro') {
      const y = -122 + Math.sin(ft * 2) * 2;
      for (const [x, dy, r] of [[-16, 2, 13], [0, -6, 17], [16, 2, 13], [6, 6, 12], [-8, 6, 12]]) tp.circle(x, y + dy, r).fill({ color: 0x5a6478 }).stroke({ width: 3, color: OUT });
      for (const [x, dy, r] of [[-16, 2, 11], [0, -6, 15], [16, 2, 11]]) tp.circle(x, y + dy - 2, r - 2).fill({ color: 0x737e94 });
      if (ft % 2.2 < 0.15) tp.poly([2, y + 14, -6, y + 30, 0, y + 30, -5, y + 44, 9, y + 24, 3, y + 24, 8, y + 14]).fill({ color: 0xffe066 }).stroke({ width: 2, color: OUT });
    }

    // Zzz
    this.zs.forEach((z, i) => {
      const k = (ft * 0.5 + i / 3) % 1;
      z.position.set(14 + k * 18, -78 - k * 40);
      z.alpha = Math.sin(k * Math.PI);
      z.scale.set(0.7 + k * 0.6);
    });

    // vara de pescar (tripulantes dos barcos)
    const v = this.vara;
    v.clear();
    if (v.visible) {
      v.moveTo(20, -24).lineTo(72, -72).stroke({ width: 3.5, color: 0x7a4a2a, cap: 'round' });
      const by = 46 + Math.sin(ft * 2.5) * 3;
      v.moveTo(72, -72).lineTo(76, by).stroke({ width: 1.2, color: 0xffffff, alpha: 0.8 });
      v.circle(76, by, 4).fill({ color: 0xd93a2b }).stroke({ width: 1.5, color: OUT });
    }
  }

  private posicionarUi() {
    // a posição real é calculada pela cena (camada de interface); aqui só os offsets locais
    this.etiqueta.position.set(0, 0);
  }

  /** Posiciona balão e etiqueta a partir de pontos já convertidos para a camada de UI. */
  placeUi(balao: { x: number; y: number }, pes: { x: number; y: number }, mostrarNome: boolean) {
    this.balao.position.set(balao.x, balao.y);
    this.etiqueta.position.set(pes.x, pes.y + 16);
    // no barco a placa já mostra o projeto; o nome aparece no painel ao clicar
    this.etiqueta.visible = mostrarNome;
  }

  destroy() {
    this.view.destroy({ children: true });
    this.ui.destroy({ children: true });
  }
}
