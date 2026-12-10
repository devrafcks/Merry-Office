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
  acessorio: Acessorio;
  /** cor da bermuda */
  calca?: number;
}

const IRIS = [0x6b4423, 0x2f6fb8, 0x3a8a4a, 0x7a4aa8, 0x8a5a1a, 0x2a2a3a];
const CALCAS = [0x3a5a9a, 0x5a4636, 0x2f5a4a, 0x6a4a7a, 0x3a3a4a, 0x8a6a3a];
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
  private topo = new Container();
  private olhosFelizes = new Graphics();
  private bracoE = new Container();
  private bracoD = new Container();
  private olhosAbertos = new Graphics();
  private olhosFechados = new Graphics();
  private olhosPreocupados = new Graphics();
  private boca = new Graphics();
  private sobrancelhas = new Graphics();
  private corSobrancelha = 0x2a1a12;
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
  private anelHover = new Graphics();
  private raio = new Graphics();
  private boia = new Graphics();
  private aneisDenDen = new Graphics();
  private bolha = new Graphics();
  private desenhado: Estado | null = null;
  private fxSujo = false;
  private acumulado = 0;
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
    this.balaoTxt = new Text({ text: '', style: { fontFamily: 'Nunito', fontSize: 18, fontWeight: '800', fill: OUT }, resolution: 2 });
    this.balaoTxt.anchor.set(0.5);
    this.balao.addChild(this.balaoBg, this.balaoTxt);
    this.ui.addChild(this.balao);

    // etiqueta com o nome
    const t = new Text({ text: nome, style: { fontFamily: 'Nunito', fontSize: 15, fontWeight: '800', fill: 0xffffff }, resolution: 2 });
    t.anchor.set(0.5);
    const bg = new Graphics();
    bg.roundRect(-t.width / 2 - 9, -12, t.width + 18, 24, 12).fill({ color: OUT, alpha: 0.8 });
    this.etiqueta.addChild(bg, t);
    this.ui.addChild(this.etiqueta);

    this.view.eventMode = 'static';
    this.view.cursor = 'pointer';
    this.view.hitArea = new Rectangle(-32, -104, 64, 110);
    this.view.on('pointertap', () => this.opts.onTap?.(this.key));
    this.view.on('pointerover', () => (this.hover = true));
    this.view.on('pointerout', () => (this.hover = false));
    this.montarEstaticos();
    this.setEstado('ocioso', '');
  }

  // ---------- desenho ----------

  private desenharCorpo() {
    const v = this.visual;
    const calca = v.calca ?? CALCAS[Math.abs(v.cor) % CALCAS.length];
    const faixa = shade(v.cor, -0.38);
    const g = new Graphics();
    // sombra
    g.ellipse(0, 0, 22, 5).fill({ color: 0x000000, alpha: 0.22 });
    // perninhas, sandálias e bermuda
    g.roundRect(-10, -13, 7, 12, 3).fill({ color: v.pele }).stroke({ width: 3, color: OUT });
    g.roundRect(3, -13, 7, 12, 3).fill({ color: v.pele }).stroke({ width: 3, color: OUT });
    g.ellipse(-7, -1.5, 7.5, 3.5).fill({ color: 0x8a5a32 }).stroke({ width: 2.5, color: OUT });
    g.ellipse(7, -1.5, 7.5, 3.5).fill({ color: 0x8a5a32 }).stroke({ width: 2.5, color: OUT });
    g.roundRect(-14, -24, 28, 13, 5).fill({ color: calca }).stroke({ width: 3, color: OUT });
    g.moveTo(0, -20).lineTo(0, -11).stroke({ width: 2, color: shade(calca, -0.3) });
    for (const x of [-12, -6, 6, 12]) g.moveTo(x, -11).lineTo(x + (x < 0 ? -1 : 1), -13).stroke({ width: 2, color: shade(calca, 0.35) });
    this.corpo.addChild(g);

    // cabelo comprido fica atrás do corpo
    if (v.cabeloLongo) {
      const c = new Graphics();
      c.roundRect(-30, -84, 60, 52, 18).fill({ color: v.cabelo }).stroke({ width: 3, color: OUT });
      this.corpo.addChild(c);
    }

    // tronco: camiseta clara com colete aberto e faixa na cintura
    const tronco = new Graphics();
    tronco.roundRect(-14, -43, 28, 23, 9).fill({ color: shade(v.cor, 0.78) }).stroke({ width: 3.5, color: OUT });
    tronco.poly([-14, -41, -3, -43, -6, -22, -14, -22]).fill({ color: v.cor }).stroke({ width: 2.5, color: OUT, join: 'round' });
    tronco.poly([14, -41, 3, -43, 6, -22, 14, -22]).fill({ color: v.cor }).stroke({ width: 2.5, color: OUT, join: 'round' });
    tronco.roundRect(4, -41, 9, 17, 4).fill({ color: 0x000000, alpha: 0.1 });
    tronco.ellipse(0, -42, 9, 3).fill({ color: 0x000000, alpha: 0.18 });
    tronco.roundRect(-15, -25, 30, 6, 3).fill({ color: faixa }).stroke({ width: 2.5, color: OUT });
    tronco.poly([8, -22, 14, -12, 9, -13]).fill({ color: faixa }).stroke({ width: 2, color: OUT, join: 'round' });
    if (v.acessorio === 'colar_contas') {
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.15 + (i / 6) * 0.7);
        tronco.circle(Math.cos(a) * 11, -43 + Math.sin(a) * 9, 3).fill({ color: i % 2 ? 0xd93a2b : 0x8a4b2a }).stroke({ width: 1.5, color: OUT });
      }
    }
    if (v.acessorio === 'tres_espadas') {
      // bainhas na cintura
      [[0xffffff, -0.5], [0x1d1d24, -0.35], [0xd93a2b, -0.2]].forEach(([cor, rot], i) => {
        const s = new Graphics();
        s.roundRect(-3, -4, 6, 34, 3).fill({ color: 0x3a2a1a }).stroke({ width: 2, color: OUT });
        s.roundRect(-4, -14, 8, 11, 2).fill({ color: cor }).stroke({ width: 2, color: OUT });
        s.rect(-6, -4, 12, 3).fill({ color: 0xc9a227 });
        s.position.set(-17 + i * 3, -28);
        s.rotation = rot;
        this.corpo.addChild(s);
      });
    }
    this.corpo.addChild(tronco);

    // bracinhos (pivô no ombro), com a manga do colete
    for (const [braco, x] of [[this.bracoE, -14], [this.bracoD, 14]] as const) {
      const b = new Graphics();
      b.roundRect(-4.5, -2, 9, 16, 4.5).fill({ color: v.pele }).stroke({ width: 3, color: OUT });
      b.roundRect(-5.5, -4, 11, 8, 4).fill({ color: v.cor }).stroke({ width: 2.5, color: OUT });
      b.circle(0, 16, 6).fill({ color: v.pele }).stroke({ width: 2.5, color: OUT });
      braco.addChild(b);
      braco.position.set(x, -39);
      this.corpo.addChild(braco);
    }
    this.bracoD.addChild(this.itemD, this.placa, this.caneca);
    this.bracoE.addChild(this.itemE);
    this.itemD.position.set(0, 17);
    this.itemE.position.set(0, 17);
    this.placa.position.set(0, 17);
    this.caneca.position.set(0, 17);
    this.desenharItens();

    // laptop na frente do corpo
    this.laptop.roundRect(-17, -16, 34, 4, 2).fill({ color: 0x9aa4b0 }).stroke({ width: 2.5, color: OUT });
    this.laptop.poly([-15, -16, 15, -16, 12, -35, -12, -35]).fill({ color: 0x3a4250 }).stroke({ width: 2.5, color: OUT });
    this.laptop.poly([-12, -18, 12, -18, 10, -32, -10, -32]).fill({ color: 0x7fe0ff });
    this.corpo.addChild(this.laptop);

    // cabeçona
    this.cabeca.position.set(0, -66);
    const rosto = new Graphics();
    // orelhas
    for (const x of [-27, 27]) rosto.ellipse(x, 4, 5.5, 7).fill({ color: v.pele }).stroke({ width: 3, color: OUT });
    for (const x of [-27, 27]) rosto.ellipse(x * 0.98, 4.5, 2.2, 3.4).fill({ color: shade(v.pele, -0.18) });
    rosto.ellipse(0, 0, 29, 27).fill({ color: v.pele }).stroke({ width: 3.5, color: OUT });
    // sombra da franja e do queixo (sombreado de anime)
    rosto.ellipse(0, -14, 25, 9).fill({ color: shade(v.pele, -0.2), alpha: 0.55 });
    rosto.moveTo(-16, 21).quadraticCurveTo(0, 28, 16, 21).quadraticCurveTo(0, 25, -16, 21).fill({ color: shade(v.pele, -0.16), alpha: 0.6 });
    rosto.ellipse(-17, 12, 6, 3.2).fill({ color: 0xff7a7a, alpha: 0.45 });
    rosto.ellipse(17, 12, 6, 3.2).fill({ color: 0xff7a7a, alpha: 0.45 });
    for (const x of [-19, -16, 15, 18]) rosto.moveTo(x, 13).lineTo(x + 1.5, 10.5).stroke({ width: 1.3, color: 0xe05a5a, alpha: 0.55 });
    rosto.moveTo(-1, 9).quadraticCurveTo(1, 10.5, 2.5, 9).stroke({ width: 1.6, color: shade(v.pele, -0.35) }); // narizinho
    this.cabeca.addChild(rosto);
    this.corSobrancelha = shade(v.cabelo === 0xf5f0e1 || v.cabelo === 0xe8e8e8 || v.cabelo === 0xf2d24a ? 0x8a6a3a : v.cabelo, -0.25);

    // olhos grandes e brilhantes
    for (const x of [-11, 11]) {
      const iris = IRIS[Math.abs(v.cor + v.cabelo) % IRIS.length];
      const lado = x < 0 ? -1 : 1;
      this.olhosAbertos.ellipse(x, 3.5, 6.8, 8.4).fill({ color: 0xffffff }).stroke({ width: 2, color: OUT });
      this.olhosAbertos.ellipse(x + 0.4, 4.8, 5.1, 6.6).fill({ color: iris });
      this.olhosAbertos.ellipse(x + 0.4, 7.4, 4, 3).fill({ color: shade(iris, 0.35), alpha: 0.75 }); // reflexo de baixo da íris
      this.olhosAbertos.ellipse(x + 0.6, 4.6, 2.7, 3.6).fill({ color: 0x120c08 });
      this.olhosAbertos.circle(x + 2.4, 1.8, 2.3).fill({ color: 0xffffff });
      this.olhosAbertos.circle(x - 1.8, 7.6, 1.1).fill({ color: 0xffffff });
      // pálpebra grossa e cílio no canto de fora
      this.olhosAbertos.moveTo(x - 7.2, 1.5).quadraticCurveTo(x, -6.8, x + 7.2, 1.5).stroke({ width: 3.4, color: OUT, cap: 'round' });
      this.olhosAbertos.moveTo(x + lado * 6.6, 0).lineTo(x + lado * 9.6, -2.6).stroke({ width: 2.4, color: OUT, cap: 'round' });
      this.olhosFechados.moveTo(x - 6, 4).quadraticCurveTo(x, 9, x + 6, 4).stroke({ width: 3, color: OUT, cap: 'round' });
      this.olhosFelizes.moveTo(x - 6, 6).quadraticCurveTo(x, -2, x + 6, 6).stroke({ width: 3.2, color: OUT, cap: 'round' });
      this.olhosPreocupados.ellipse(x, 4, 4.5, 5.5).fill({ color: 0xffffff }).stroke({ width: 2.5, color: OUT });
      this.olhosPreocupados.circle(x, 5, 2.6).fill({ color: 0x1d1612 });
    }
    this.olhosPreocupados.moveTo(-17, -6).lineTo(-6, -2).moveTo(6, -2).lineTo(17, -6).stroke({ width: 3, color: OUT, cap: 'round' });
    this.cabeca.addChild(this.olhosAbertos, this.olhosFechados, this.olhosFelizes, this.olhosPreocupados, this.boca);
    // cabelo e acessórios foram desenhados para uma cabeça de raio 21: o "topo" amplia
    this.topo.scale.set(1.36);
    this.topo.position.set(0, -1);
    this.cabeca.addChild(this.topo);
    this.cabeca.addChild(this.sobrancelhas); // por cima da franja, como nos desenhos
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
      // contorno espetado ao redor do topo da cabeça + franja em zigue-zague
      const pts: number[] = [];
      const n = 11;
      for (let i = 0; i <= n; i++) {
        const a = Math.PI - 0.12 + (i * (Math.PI + 0.24)) / n;
        const r = i % 2 ? 28 : 21.5;
        pts.push(Math.cos(a) * r, Math.sin(a) * r * 0.95 - 2);
      }
      pts.push(15, -6, 10, 0, 4, -9, -2, -2, -8, -9, -13, -2, -17, -7);
      g.poly(pts);
    }
    g.fill({ color: v.cabelo }).stroke({ width: 3, color: OUT, join: 'round' });
    // brilho do cabelo
    g.moveTo(-14, -12).quadraticCurveTo(-7, -21, 4, -20).stroke({ width: 2.6, color: shade(v.cabelo, 0.45), alpha: 0.85, cap: 'round' });
    g.moveTo(8, -19).lineTo(11, -18).stroke({ width: 2.6, color: shade(v.cabelo, 0.45), alpha: 0.85, cap: 'round' });
    if (v.cabeloLongo) {
      g.roundRect(-24, -6, 8, 26, 4).fill({ color: v.cabelo }).stroke({ width: 3, color: OUT });
      g.roundRect(16, -6, 8, 26, 4).fill({ color: v.cabelo }).stroke({ width: 3, color: OUT });
    }
    this.topo.addChild(g);
  }

  private desenharAcessorioCabeca() {
    const v = this.visual;
    const g = new Graphics();
    switch (v.acessorio) {
      case 'chapeu_palha':
        g.ellipse(0, -14, 33, 8).fill({ color: 0xf2c94c }).stroke({ width: 3, color: OUT });
        g.moveTo(-18, -15).bezierCurveTo(-18, -40, 18, -40, 18, -15).closePath().fill({ color: 0xf2c94c }).stroke({ width: 3, color: OUT });
        g.rect(-18, -22, 36, 6).fill({ color: 0xd93a2b }).stroke({ width: 2, color: OUT });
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
    this.topo.addChild(g);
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
    const w = Math.max(46, this.balaoTxt.width + 26);
    this.larguraBalao = w;
    const h = 34;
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
    return { x: 0, y: -108 - (this.estado === 'erro' ? 36 : 0) + this.balaoDy };
  }

  // ---------- animação ----------

  /** Partes animadas que antes eram redesenhadas a cada quadro: agora são desenhadas uma vez. */
  private montarEstaticos() {
    this.anel.ellipse(0, 0, 30, 9).stroke({ width: 4, color: 0xffd23a });
    this.anelHover.ellipse(0, 0, 30, 9).stroke({ width: 4, color: 0xffffff, alpha: 0.6 });
    this.anel.visible = false;
    this.anelHover.visible = false;
    this.view.addChildAt(this.anelHover, 1);

    // nuvem de tempestade e raio
    const y = -140;
    for (const [x, dy, r] of [[-16, 2, 13], [0, -6, 17], [16, 2, 13], [6, 6, 12], [-8, 6, 12]]) this.tempestade.circle(x, y + dy, r).fill({ color: 0x5a6478 }).stroke({ width: 3, color: OUT });
    for (const [x, dy, r] of [[-16, 2, 11], [0, -6, 15], [16, 2, 11]]) this.tempestade.circle(x, y + dy - 2, r - 2).fill({ color: 0x737e94 });
    this.raio.poly([2, y + 14, -6, y + 30, 0, y + 30, -5, y + 44, 9, y + 24, 3, y + 24, 8, y + 14]).fill({ color: 0xffe066 }).stroke({ width: 2, color: OUT });
    this.tempestade.addChild(this.raio);

    // vara de pescar com boia
    this.vara.moveTo(20, -24).lineTo(72, -72).stroke({ width: 3.5, color: 0x7a4a2a, cap: 'round' });
    this.vara.moveTo(72, -72).lineTo(76, 46).stroke({ width: 1.2, color: 0xffffff, alpha: 0.8 });
    this.boia.circle(0, 0, 4).fill({ color: 0xd93a2b }).stroke({ width: 1.5, color: OUT });
    this.boia.position.set(76, 46);
    this.vara.addChild(this.boia);

    // anéis do caracol-telefone tocando
    for (let i = 0; i < 2; i++) {
      const r = 10 + i * 7;
      this.aneisDenDen.moveTo(r * Math.cos(-0.9), r * Math.sin(-0.9)).arc(0, 0, r, -0.9, 0.3).stroke({ width: 2.5, color: 0xd93a2b, alpha: 0.8 - i * 0.3 });
    }
    this.aneisDenDen.position.set(46, -18);
    this.view.addChild(this.aneisDenDen);

    // bolha de quem está cochilando
    this.bolha.circle(0, 0, 4).fill({ color: 0xcfefff, alpha: 0.8 }).stroke({ width: 1.5, color: OUT });
    this.bolha.position.set(8, 16);
    this.cabeca.addChild(this.bolha);
  }

  /** Boca e sobrancelhas: só mudam quando o estado muda. */
  private desenharRosto(e: Estado) {
    const dormindo = e === 'ocioso';
    const sb = this.sobrancelhas;
    sb.clear();
    if (e !== 'erro') {
      for (const x of [-11, 11]) {
        const dentro = x < 0 ? 1 : -1; // lado de dentro (perto do nariz)
        let yDentro = -11;
        let yFora = -11;
        let meio = -13;
        if (e === 'trabalhando') {
          yDentro = -9; // concentrado
          yFora = -12;
          meio = -12;
        } else if (e === 'esperando_voce' || e === 'terminou') {
          yDentro = -14;
          yFora = -13;
          meio = -17;
        } else if (e === 'pensando' && x > 0) {
          yDentro = -15;
          yFora = -14;
          meio = -18;
        } else if (dormindo) {
          yDentro = -9;
          yFora = -9;
          meio = -10;
        }
        sb.moveTo(x - dentro * 5.5, yFora).quadraticCurveTo(x, meio, x + dentro * 5.5, yDentro).stroke({ width: 2.6, color: this.corSobrancelha, cap: 'round' });
      }
    }

    const b = this.boca;
    b.clear();
    if (e === 'terminou' || e === 'trabalhando') {
      // sorrisão aberto
      const l = e === 'terminou' ? 12 : 8;
      const fundo = e === 'terminou' ? 30 : 23;
      b.moveTo(-l, 13).lineTo(l, 13).quadraticCurveTo(0, fundo, -l, 13).closePath().fill({ color: 0x8a1f1f }).stroke({ width: 2.5, color: OUT, join: 'round' });
      b.rect(-l + 2, 13.5, l * 2 - 4, 3).fill({ color: 0xffffff });
      b.ellipse(0, 13 + (fundo - 13) * 0.42, l * 0.42, 2.6).fill({ color: 0xff8a8a });
    } else if (e === 'erro') b.moveTo(-8, 17).quadraticCurveTo(-4, 13, 0, 17).quadraticCurveTo(4, 21, 8, 17).stroke({ width: 2.8, color: OUT, cap: 'round' });
    else if (e === 'pensando') b.ellipse(5, 16, 3, 2.5).fill({ color: 0x8a1f1f }).stroke({ width: 2.2, color: OUT });
    else if (e === 'esperando_voce') b.ellipse(0, 16, 5.5, 6).fill({ color: 0x8a1f1f }).stroke({ width: 2.5, color: OUT });
    else if (dormindo) b.moveTo(-4, 16).quadraticCurveTo(0, 18, 4, 16).stroke({ width: 2.4, color: OUT, cap: 'round' });
    else b.moveTo(-7, 13).quadraticCurveTo(0, 20, 7, 13).stroke({ width: 3, color: OUT, cap: 'round' });
  }

  update(t: number, dt: number) {
    const e = this.estado;
    const ft = t + this.fase;
    if (this.desenhado !== e) {
      this.desenharRosto(e);
      this.desenhado = e;
    }
    this.corpo.position.set(0, 0);
    this.corpo.scale.set(1, 1 + Math.sin(ft * 2.2) * 0.015);
    this.cabeca.rotation = 0;
    this.corpo.rotation = 0;

    // piscar
    this.piscar -= dt;
    const piscando = this.piscar < 0.12;
    if (this.piscar < 0) this.piscar = 2.5 + Math.random() * 3;

    const dormindo = e === 'ocioso';
    const feliz = e === 'terminou';
    this.olhosAbertos.visible = !dormindo && !feliz && e !== 'erro' && !piscando;
    this.olhosFechados.visible = dormindo || (piscando && e !== 'erro' && !feliz);
    this.olhosFelizes.visible = feliz;
    this.olhosPreocupados.visible = e === 'erro';

    // braços e objetos por estado
    this.laptop.visible = e === 'trabalhando';
    this.placa.visible = e === 'esperando_voce';
    this.caneca.visible = e === 'terminou';
    this.itemD.visible = e !== 'esperando_voce' && e !== 'terminou';
    this.denDen.visible = e === 'esperando_voce';
    this.tempestade.visible = e === 'erro';
    this.vara.visible = dormindo && !!this.opts.pescador;
    this.bolha.visible = dormindo;
    const comZ = dormindo && !this.opts.pescador;
    for (const z of this.zs) z.visible = comZ;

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
        const toque = ft % 1.4 < 0.7;
        this.denDen.rotation = toque ? Math.sin(ft * 60) * 0.12 : 0;
        this.aneisDenDen.visible = toque;
        if (toque) this.aneisDenDen.scale.set(1 + ((ft * 30) % 7) / 14);
        break;
      }
      case 'erro': {
        rE = 0.35;
        rD = -0.35;
        this.corpo.position.x = Math.sin(ft * 40) * 0.8;
        this.tempestade.y = Math.sin(ft * 2) * 2;
        this.raio.visible = ft % 2.2 < 0.15;
        break;
      }
      case 'ocioso': {
        this.cabeca.rotation = 0.12 + Math.sin(ft * 0.8) * 0.04;
        if (this.opts.pescador) {
          rD = -1.0;
          this.boia.y = 46 + Math.sin(ft * 2.5) * 3;
        }
        this.bolha.scale.set(0.6 + Math.abs(Math.sin(ft * 0.9)) * 0.7);
        if (comZ) {
          this.zs.forEach((z, i) => {
            const k = (ft * 0.5 + i / 3) % 1;
            z.position.set(20 + k * 18, -96 - k * 40);
            z.alpha = Math.sin(k * Math.PI);
            z.scale.set(0.7 + k * 0.6);
          });
        }
        break;
      }
      case 'terminou': {
        rE = 2.6 + Math.sin(ft * 6) * 0.15;
        rD = -2.6 - Math.sin(ft * 6) * 0.15;
        this.corpo.position.y = -Math.abs(Math.sin(ft * 5)) * 7;
        break;
      }
    }
    if (e !== 'esperando_voce') this.aneisDenDen.visible = false;
    this.bracoE.rotation = rE;
    this.bracoD.rotation = rD;
    this.placa.rotation = -rD;
    this.caneca.rotation = -rD;

    // anel de seleção (só escala, sem redesenhar)
    this.anel.visible = this.selecionado;
    this.anelHover.visible = this.hover && !this.selecionado;
    if (this.selecionado || this.hover) {
      const p = 1 + Math.sin(ft * 5) * 0.08;
      this.anel.scale.set(p);
      this.anelHover.scale.set(p);
    }

    this.atualizarParticulas(dt);
  }

  /** Vapor, confete e chuva. Só redesenha quando há partículas, e a 30 quadros por segundo. */
  private atualizarParticulas(dt: number) {
    const e = this.estado;
    this.acumulado += dt;
    if (this.acumulado < 1 / 30) return;
    const passo = this.acumulado;
    this.acumulado = 0;

    this.proxParticula -= passo;
    if (this.proxParticula <= 0) {
      if (e === 'trabalhando') {
        this.particulas.push({ x: (Math.random() - 0.5) * 10 + 6, y: -40, vx: (Math.random() - 0.5) * 8, vy: -26, vida: 0, max: 1.4, r: 3, cor: 0xffffff });
        this.proxParticula = 0.32;
      } else if (e === 'terminou') {
        const cores = [0xffd23a, 0xff6ab0, 0x5ad0ff, 0x7ae05a];
        this.particulas.push({ x: (Math.random() - 0.5) * 56, y: -108, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 30, vida: 0, max: 1.3, r: 3, cor: cores[Math.floor(Math.random() * cores.length)] });
        this.proxParticula = 0.14;
      } else if (e === 'erro') {
        this.particulas.push({ x: (Math.random() - 0.5) * 44, y: -134, vx: 0, vy: 160, vida: 0, max: 0.45, r: 1, cor: 0x7fc4ff });
        this.proxParticula = 0.07;
      } else {
        this.proxParticula = 0.3;
      }
    }
    if (this.particulas.length === 0) {
      if (this.fxSujo) {
        this.fx.clear();
        this.fxSujo = false;
      }
      return;
    }
    const g = this.fx;
    g.clear();
    for (const p of this.particulas) {
      p.vida += passo;
      p.x += p.vx * passo;
      p.y += p.vy * passo;
      const k = p.vida / p.max;
      if (e === 'terminou' || p.cor !== 0xffffff) p.vy += 60 * passo;
      if (p.r === 1) g.moveTo(p.x, p.y).lineTo(p.x - 1, p.y + 7).stroke({ width: 2, color: p.cor, alpha: 1 - k });
      else if (p.cor === 0xffffff) g.circle(p.x, p.y, p.r + k * 7).fill({ color: 0xffffff, alpha: 0.75 * (1 - k) });
      else g.star(p.x, p.y, 5, 4, 2).fill({ color: p.cor, alpha: 1 - k });
    }
    this.particulas = this.particulas.filter((p) => p.vida < p.max);
    this.fxSujo = true;
  }

  /** Posiciona balão e etiqueta a partir de pontos já convertidos para a camada de UI. */
  placeUi(balao: { x: number; y: number }, pes: { x: number; y: number }, mostrarNome: boolean) {
    this.balao.position.set(balao.x, balao.y);
    this.etiqueta.position.set(pes.x, pes.y + 20);
    // no barco a placa já mostra o projeto; o nome aparece no painel ao clicar
    this.etiqueta.visible = mostrarNome;
  }

  destroy() {
    this.view.destroy({ children: true });
    this.ui.destroy({ children: true });
  }
}
