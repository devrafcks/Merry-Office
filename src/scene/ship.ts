// O Merry Office: uma caravela pequena cortada de lado como casa de bonecas.
// Tudo desenhado em código. Proa (carneiro) à direita, popa (pomar) à esquerda.
import { Container, Graphics, Text } from 'pixi.js';
import type { Lugar } from '../../agents.config.ts';
import { OUT, rng, shade } from './util.ts';

const MADEIRA = 0xe9c48c;
const MADEIRA_ESC = 0xc9935a;
const VIGA = 0x7a4a2a;
const INTERIOR = 0x6e4229;

export interface Ponto {
  x: number;
  y: number;
}

export interface Lanterna extends Ponto {
  interna: boolean;
}

/** Onde cada personagem fica (posição dos pés, em coordenadas do navio). */
export const SLOTS: Record<Lugar, Ponto[]> = {
  figura_proa: [{ x: 1550, y: 300 }],
  pomar: [{ x: 330, y: 325 }, { x: 255, y: 325 }, { x: 405, y: 325 }],
  cabine: [{ x: 278, y: 598 }, { x: 432, y: 598 }],
  cozinha: [{ x: 598, y: 598 }, { x: 700, y: 598 }],
  reuniao: [{ x: 885, y: 598 }, { x: 960, y: 598 }],
  leitura: [{ x: 1062, y: 598 }, { x: 1200, y: 598 }],
  enfermaria: [{ x: 1300, y: 598 }, { x: 1380, y: 598 }],
  bancada: [{ x: 572, y: 436 }, { x: 742, y: 436 }],
  porao: [{ x: 800, y: 770 }, { x: 690, y: 770 }, { x: 910, y: 770 }],
  gavea: [{ x: 880, y: 146 }],
  vigia: [{ x: 1418, y: 403 }],
  conves: [{ x: 980, y: 436 }, { x: 1080, y: 436 }, { x: 1180, y: 436 }, { x: 1280, y: 436 }, { x: 830, y: 436 }],
};

export const LANTERNAS: Lanterna[] = [
  { x: 168, y: 352, interna: false },
  { x: 880, y: 334, interna: false },
  { x: 1452, y: 360, interna: false },
  { x: 455, y: 392, interna: false },
  { x: 345, y: 392, interna: true },
  { x: 615, y: 486, interna: true },
  { x: 885, y: 486, interna: true },
  { x: 1130, y: 486, interna: true },
  { x: 1345, y: 486, interna: true },
  { x: 800, y: 640, interna: true },
];

function casco(g: Graphics) {
  g.moveTo(195, 322)
    .lineTo(442, 322)
    .lineTo(456, 438)
    .lineTo(1366, 438)
    .lineTo(1398, 404)
    .lineTo(1502, 390)
    .bezierCurveTo(1494, 560, 1452, 720, 1352, 816)
    .bezierCurveTo(1100, 884, 600, 888, 330, 832)
    .bezierCurveTo(250, 792, 204, 600, 195, 322)
    .closePath();
}

function interior(g: Graphics) {
  g.moveTo(222, 348)
    .lineTo(428, 348)
    .lineTo(430, 462)
    .lineTo(1442, 462)
    .bezierCurveTo(1440, 600, 1405, 720, 1322, 792)
    .bezierCurveTo(1000, 832, 620, 832, 352, 792)
    .bezierCurveTo(272, 742, 230, 600, 222, 348)
    .closePath();
}

export class Ship {
  view = new Container();
  back = new Container();
  chars = new Container();
  front = new Container();
  private animado = new Graphics();
  private bandeira = new Graphics();
  /** o que se mexe fica fora da parte fixa (que vira uma textura só) */
  private vivo = new Container();
  private rand = rng(42);

  constructor() {
    this.view.addChild(this.back, this.vivo, this.chars, this.front);
    this.desenharMastroEVelas();
    this.desenharCasco();
    this.desenharComodos();
    this.desenharConves();
    this.desenharCarneiro();
    this.desenharLanternas();
    this.vivo.addChild(this.bandeira, this.animado);
    this.desenharFrente();
    // a parte fixa do navio (centenas de formas) vira uma textura desenhada uma vez;
    // resolução alta para continuar nítida com zoom
    this.back.cacheAsTexture({ resolution: 2.5, antialias: true });
  }

  // ---------- estrutura ----------

  private desenharCasco() {
    const g = new Graphics();
    casco(g);
    g.fill({ color: MADEIRA }).stroke({ width: 7, color: OUT, join: 'round' });
    // tábuas do casco na parte de baixo
    for (let i = 0; i < 5; i++) {
      const y = 800 + i * 16;
      g.moveTo(300 + i * 18, y).quadraticCurveTo(840, y + 50 - i * 6, 1380 - i * 30, y - 10).stroke({ width: 2.5, color: MADEIRA_ESC });
    }
    // faixa pintada perto do convés
    g.moveTo(456, 452).lineTo(1372, 452).stroke({ width: 4, color: 0xb5452e, alpha: 0.9 });
    // remendos com pregos
    const remendo = (x: number, y: number, w: number, h: number, rot = 0) => {
      const r = new Graphics();
      r.roundRect(-w / 2, -h / 2, w, h, 3).fill({ color: shade(MADEIRA, -0.12) }).stroke({ width: 3, color: OUT });
      for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) r.circle((px * (w - 8)) / 2, (py * (h - 8)) / 2, 2).fill({ color: OUT });
      r.position.set(x, y);
      r.rotation = rot;
      this.back.addChild(r);
    };
    this.back.addChild(g);
    remendo(1468, 560, 30, 24, 0.15);
    remendo(1430, 700, 36, 22, -0.1);
    remendo(212, 520, 18, 30, 0.05);
    remendo(420, 812, 40, 20, 0.08);
    remendo(1180, 832, 34, 18, -0.06);
  }

  private desenharComodos() {
    const salas = new Container();
    const mascara = new Graphics();
    interior(mascara);
    mascara.fill({ color: 0xffffff });
    salas.mask = mascara;
    this.back.addChild(salas, mascara);

    const g = new Graphics();
    salas.addChild(g);
    // fundo geral do interior
    g.rect(200, 330, 1260, 520).fill({ color: INTERIOR });

    // paredes de cada cômodo
    const parede = (x: number, y: number, w: number, h: number, cor: number, listras = true) => {
      g.rect(x, y, w, h).fill({ color: cor });
      if (listras) for (let px = x + 18; px < x + w; px += 26) g.moveTo(px, y).lineTo(px, y + h).stroke({ width: 2, color: shade(cor, -0.08) });
    };
    parede(222, 348, 248, 252, 0x9c4a36); // cabine
    parede(470, 462, 290, 138, 0xf1dfb8, false); // cozinha (azulejos)
    for (let x = 470; x < 760; x += 24) g.moveTo(x, 462).lineTo(x, 600).stroke({ width: 1.5, color: 0xd9c49a });
    for (let y = 462; y < 600; y += 24) g.moveTo(470, y).lineTo(760, y).stroke({ width: 1.5, color: 0xd9c49a });
    parede(760, 462, 250, 138, 0xcf9e62); // reunião
    parede(1010, 462, 240, 138, 0x5b7d5c); // leitura
    parede(1250, 462, 200, 138, 0xe8efe6, false); // enfermaria
    parede(222, 614, 1230, 170, 0x5a3822); // porão

    // pisos e vigas
    g.rect(200, 598, 1260, 16).fill({ color: VIGA }).stroke({ width: 3, color: OUT });
    for (let x = 220; x < 1450; x += 60) g.moveTo(x, 600).lineTo(x, 612).stroke({ width: 2, color: shade(VIGA, -0.25) });
    g.rect(200, 770, 1260, 14).fill({ color: VIGA }).stroke({ width: 3, color: OUT });
    g.rect(428, 448, 1030, 16).fill({ color: VIGA }); // teto do andar de cima
    g.moveTo(428, 464).lineTo(1450, 464).stroke({ width: 3, color: OUT });
    for (const x of [470, 760, 1010, 1250]) {
      const topo = x === 470 ? 348 : 462;
      g.rect(x - 6, topo, 12, 600 - topo).fill({ color: VIGA }).stroke({ width: 3, color: OUT });
    }

    // ---- cabine do capitão: janelas da popa, mesa de mapas, estante
    for (let i = 0; i < 3; i++) {
      const x = 238 + i * 34;
      g.roundRect(x, 372, 26, 48, 12).fill({ color: 0x9fd4f2 }).stroke({ width: 3, color: OUT });
      g.moveTo(x + 13, 372).lineTo(x + 13, 420).stroke({ width: 2, color: OUT });
    }
    g.rect(332, 560, 70, 10).fill({ color: 0x7a4a2a }).stroke({ width: 3, color: OUT });
    g.rect(338, 570, 8, 28).fill({ color: 0x5a3420 });
    g.rect(388, 570, 8, 28).fill({ color: 0x5a3420 });
    g.poly([326, 562, 408, 562, 400, 548, 334, 548]).fill({ color: 0xf4e3b5 }).stroke({ width: 2.5, color: OUT });
    g.moveTo(342, 556).lineTo(356, 552).lineTo(370, 557).lineTo(384, 551).stroke({ width: 2, color: 0x2f7ab0 });
    g.moveTo(386, 549).lineTo(394, 557).moveTo(394, 549).lineTo(386, 557).stroke({ width: 2.5, color: 0xd93a2b });
    // globo
    g.circle(440, 520, 14).fill({ color: 0x4fa3d9 }).stroke({ width: 3, color: OUT });
    g.moveTo(434, 512).quadraticCurveTo(440, 520, 446, 526).stroke({ width: 3, color: 0x3f8a4a });
    g.rect(437, 534, 6, 14).fill({ color: 0x5a3420 });
    // quadro com mapa na parede
    g.rect(352, 440, 80, 56).fill({ color: 0xf4e3b5 }).stroke({ width: 4, color: 0x5a3420 });
    g.moveTo(362, 480).quadraticCurveTo(380, 450, 396, 470).quadraticCurveTo(410, 484, 422, 456).stroke({ width: 2, color: 0x9c4a36 });

    // ---- cozinha: fogão, panelas, mesa de jantar
    g.rect(480, 528, 70, 70).fill({ color: 0x3a3a44 }).stroke({ width: 3, color: OUT });
    g.rect(492, 560, 46, 26).fill({ color: 0x22222a }).stroke({ width: 2, color: OUT });
    g.rect(505, 470, 18, 58).fill({ color: 0x3a3a44 }).stroke({ width: 3, color: OUT }); // chaminé
    g.roundRect(486, 512, 36, 18, 4).fill({ color: 0x9aa4b0 }).stroke({ width: 3, color: OUT }); // panela
    for (let i = 0; i < 3; i++) {
      const x = 580 + i * 34;
      g.moveTo(x, 470).lineTo(x, 484).stroke({ width: 2, color: OUT });
      g.circle(x, 494, 11).fill({ color: 0x6a6a74 }).stroke({ width: 3, color: OUT });
    }
    g.rect(640, 562, 104, 10).fill({ color: 0xa86a3a }).stroke({ width: 3, color: OUT });
    g.rect(648, 572, 8, 26).fill({ color: 0x7a4a2a });
    g.rect(728, 572, 8, 26).fill({ color: 0x7a4a2a });
    for (const x of [662, 692, 722]) g.ellipse(x, 559, 11, 4).fill({ color: 0xffffff }).stroke({ width: 2, color: OUT });
    g.circle(692, 551, 7).fill({ color: 0xf28a2e }).stroke({ width: 2, color: OUT }); // tangerina no prato

    // ---- mesa de reunião
    g.roundRect(830, 560, 120, 12, 6).fill({ color: 0x8a5a32 }).stroke({ width: 3, color: OUT });
    g.rect(884, 572, 12, 26).fill({ color: 0x6a4224 });
    for (const x of [818, 962]) {
      g.rect(x - 10, 560, 20, 8).fill({ color: 0xb5452e }).stroke({ width: 2.5, color: OUT });
      g.rect(x - 10, 534, 6, 28).fill({ color: 0x7a4a2a });
      g.rect(x - 8, 568, 4, 30).fill({ color: 0x7a4a2a });
      g.rect(x + 4, 568, 4, 30).fill({ color: 0x7a4a2a });
    }
    // quadro com gráfico
    g.rect(800, 478, 96, 60).fill({ color: 0xfaf7ee }).stroke({ width: 4, color: 0x5a3420 });
    [18, 30, 24, 42].forEach((h, i) => g.rect(812 + i * 20, 528 - h, 12, h).fill({ color: [0x3f8fd9, 0x2fa86b, 0xe8a92a, 0xd93a2b][i] }));
    // relógio
    g.circle(988, 524, 15).fill({ color: 0xfaf7ee }).stroke({ width: 4, color: 0x5a3420 });
    g.moveTo(988, 524).lineTo(988, 514).moveTo(988, 524).lineTo(996, 528).stroke({ width: 2.5, color: OUT });

    // ---- cantinho de leitura: estante, rede, poltrona
    g.rect(1020, 472, 62, 126).fill({ color: 0x7a4a2a }).stroke({ width: 3, color: OUT });
    const coresLivros = [0xd93a2b, 0x3f8fd9, 0xf2c230, 0x2fa86b, 0x9b59b6, 0xe8573a, 0xfaf7ee];
    for (let prat = 0; prat < 4; prat++) {
      const y = 476 + prat * 30;
      g.rect(1020, y + 26, 62, 4).fill({ color: 0x5a3420 });
      let x = 1024;
      while (x < 1076) {
        const w = 5 + Math.floor(this.rand() * 5);
        const h = 16 + Math.floor(this.rand() * 9);
        g.rect(x, y + 26 - h, w, h).fill({ color: coresLivros[Math.floor(this.rand() * coresLivros.length)] }).stroke({ width: 1, color: OUT });
        x += w + 1;
      }
    }
    g.moveTo(1112, 492).quadraticCurveTo(1175, 560, 1240, 492).stroke({ width: 4, color: OUT });
    g.moveTo(1112, 492).quadraticCurveTo(1175, 548, 1240, 492).quadraticCurveTo(1175, 566, 1112, 492).fill({ color: 0xf2c230 }).stroke({ width: 3, color: OUT });
    for (let i = 1; i < 6; i++) g.moveTo(1112 + i * 21, 500 + Math.sin((i / 6) * Math.PI) * 40).lineTo(1112 + i * 21, 520 + Math.sin((i / 6) * Math.PI) * 36).stroke({ width: 2, color: 0xd93a2b });
    g.circle(1112, 490, 4).fill({ color: OUT });
    g.circle(1240, 490, 4).fill({ color: OUT });

    // ---- enfermaria: maca, cruz, armário
    g.rect(1300, 498, 30, 30).fill({ color: 0xffffff }).stroke({ width: 3, color: OUT });
    g.rect(1311, 503, 8, 20).fill({ color: 0xd93a2b });
    g.rect(1305, 509, 20, 8).fill({ color: 0xd93a2b });
    g.roundRect(1310, 566, 96, 14, 5).fill({ color: 0xffffff }).stroke({ width: 3, color: OUT });
    g.roundRect(1312, 556, 26, 12, 5).fill({ color: 0xdfe8ef }).stroke({ width: 2, color: OUT });
    g.rect(1318, 580, 6, 18).fill({ color: 0x9aa4b0 });
    g.rect(1392, 580, 6, 18).fill({ color: 0x9aa4b0 });
    g.rect(1262, 516, 26, 82).fill({ color: 0xdfe8ef }).stroke({ width: 3, color: OUT });
    g.circle(1275, 536, 4).fill({ color: 0x2fa86b });
    g.circle(1275, 556, 4).fill({ color: 0xe8573a });

    // ---- porão: barris (servidores do Jinbe) e caixotes
    const barril = (x: number, y: number, s = 1) => {
      g.ellipse(x, y - 30 * s, 22 * s, 30 * s).fill({ color: 0xa8682f }).stroke({ width: 3, color: OUT });
      g.moveTo(x - 21 * s, y - 44 * s).quadraticCurveTo(x, y - 40 * s, x + 21 * s, y - 44 * s).stroke({ width: 3, color: 0x55555f });
      g.moveTo(x - 21 * s, y - 16 * s).quadraticCurveTo(x, y - 12 * s, x + 21 * s, y - 16 * s).stroke({ width: 3, color: 0x55555f });
    };
    [300, 352, 404, 1140, 1196, 1252].forEach((x, i) => barril(x, 770, i % 2 ? 0.9 : 1));
    barril(326, 712, 0.85);
    barril(1168, 714, 0.85);
    const caixote = (x: number, y: number, w: number, h: number) => {
      g.rect(x, y - h, w, h).fill({ color: 0xc08a4a }).stroke({ width: 3, color: OUT });
      g.moveTo(x, y - h).lineTo(x + w, y).moveTo(x + w, y - h).lineTo(x, y).stroke({ width: 2, color: 0x8a5a2a });
    };
    caixote(470, 770, 54, 44);
    caixote(1040, 770, 60, 50);
    caixote(1050, 720, 40, 34);
    // rack de barris com luzinhas (o banco de dados)
    for (let i = 0; i < 3; i++) {
      const x = 590 + i * 34;
      g.roundRect(x, 690, 28, 80, 6).fill({ color: 0x8a5528 }).stroke({ width: 3, color: OUT });
    }
    // cordas
    g.circle(985, 750, 16).stroke({ width: 5, color: 0xc9a76a });
    g.circle(985, 750, 9).stroke({ width: 4, color: 0xc9a76a });

    // ---- acabamento: luz das lamparinas, sombras de teto, rodapé, tapetes e escotilhas
    const luz = new Graphics();
    salas.addChild(luz);
    // sombra embaixo de cada teto e escurecido perto do chão
    luz.rect(222, 348, 248, 16).fill({ color: 0x000000, alpha: 0.22 });
    luz.rect(470, 464, 982, 18).fill({ color: 0x000000, alpha: 0.2 });
    luz.rect(222, 614, 1230, 18).fill({ color: 0x000000, alpha: 0.28 });
    for (const [x, w] of [[222, 248], [470, 290], [760, 250], [1010, 240], [1250, 200]] as const) {
      luz.rect(x, 560, w, 28).fill({ color: 0x000000, alpha: 0.07 });
    }
    // rodapés
    luz.rect(222, 588, 1230, 10).fill({ color: 0x4a2c18 });
    luz.moveTo(222, 588).lineTo(1452, 588).stroke({ width: 2, color: 0x2a1a10, alpha: 0.6 });
    // cones de luz quente das lamparinas
    const cone = (lx: number, ly: number, piso: number, abre: number) => {
      luz.poly([lx - 7, ly + 12, lx + 7, ly + 12, lx + abre, piso, lx - abre, piso]).fill({ color: 0xffd98a, alpha: 0.11 });
      luz.ellipse(lx, piso - 2, abre * 0.85, 7).fill({ color: 0xffe2a0, alpha: 0.16 });
    };
    cone(345, 392, 598, 70);
    cone(615, 486, 598, 60);
    cone(885, 486, 598, 62);
    cone(1130, 486, 598, 60);
    cone(1345, 486, 598, 52);
    cone(800, 640, 770, 90);
    // tapetes
    luz.ellipse(1135, 597, 72, 8).fill({ color: 0xb5452e }).stroke({ width: 2.5, color: OUT });
    luz.ellipse(1135, 597, 56, 5).stroke({ width: 2, color: 0xf2c230 });
    luz.ellipse(890, 598, 84, 7).fill({ color: 0x3f6fa8 }).stroke({ width: 2.5, color: OUT });
    luz.ellipse(890, 598, 66, 4).stroke({ width: 2, color: 0xe9d6a8 });
    // vasinho de planta na cozinha
    luz.roundRect(736, 574, 18, 16, 3).fill({ color: 0xb5452e }).stroke({ width: 2.5, color: OUT });
    for (const [dx, dy, r] of [[-6, -6, 7], [6, -8, 7], [0, -14, 7]] as const) luz.circle(745 + dx, 574 + dy, r).fill({ color: 0x3f9a4a }).stroke({ width: 2, color: OUT });
    // tábuas do porão e escotilhas com o mar lá fora
    for (let y = 640; y < 762; y += 24) luz.moveTo(222, y).lineTo(1452, y).stroke({ width: 1.5, color: 0x000000, alpha: 0.16 });
    for (const x of [736, 884]) {
      luz.circle(x, 652, 19).fill({ color: 0x3f8fd0 }).stroke({ width: 6, color: 0xc9a227 });
      luz.circle(x, 652, 22).stroke({ width: 2.5, color: OUT });
      luz.moveTo(x - 19, 657).quadraticCurveTo(x, 650, x + 19, 657).lineTo(x + 19, 662).lineTo(x - 19, 662).closePath().fill({ color: 0x2a6fae });
      luz.moveTo(x - 9, 641).quadraticCurveTo(x - 4, 637, x + 2, 639).stroke({ width: 2.5, color: 0xffffff, alpha: 0.7, cap: 'round' });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        luz.circle(x + Math.cos(a) * 22, 652 + Math.sin(a) * 22, 1.8).fill({ color: OUT });
      }
    }

    // placas dos cômodos
    const placa = (x: number, y: number, txt: string) => {
      const t = new Text({ text: txt, style: { fontFamily: 'Baloo 2', fontSize: 15, fontWeight: '700', fill: 0xfdf3d6 }, resolution: 2 });
      t.anchor.set(0.5);
      const bg = new Graphics();
      bg.roundRect(-t.width / 2 - 8, -11, t.width + 16, 22, 6).fill({ color: 0x5a3420 }).stroke({ width: 2.5, color: OUT });
      const c = new Container();
      c.addChild(bg, t);
      c.position.set(x, y);
      salas.addChild(c);
    };
    placa(400, 374, 'Cabine');
    placa(690, 476, 'Cozinha');
    placa(950, 482, 'Reunião');
    placa(1190, 474, 'Leitura');
    placa(1395, 476, 'Enfermaria');
    placa(1330, 634, 'Porão');
  }

  private desenharConves() {
    const g = new Graphics();
    // corrimão do convés principal
    g.rect(456, 406, 912, 8).fill({ color: MADEIRA_ESC }).stroke({ width: 3, color: OUT });
    for (let x = 470; x < 1366; x += 28) g.rect(x - 3, 414, 6, 24).fill({ color: MADEIRA_ESC }).stroke({ width: 2, color: OUT });
    g.moveTo(458, 408).lineTo(1366, 408).stroke({ width: 2, color: 0xf2d7a8, alpha: 0.9 });
    for (let x = 476; x < 1366; x += 44) g.circle(x, 455, 2.6).fill({ color: 0x3a2414 });
    // corrimão da popa (pomar)
    g.rect(198, 294, 244, 7).fill({ color: MADEIRA_ESC }).stroke({ width: 3, color: OUT });
    for (let x = 206; x < 440; x += 26) g.rect(x - 3, 301, 6, 21).fill({ color: MADEIRA_ESC }).stroke({ width: 2, color: OUT });
    // pé de tangerina em vasos
    for (const [x, s] of [[232, 0.85], [292, 1], [372, 0.95], [428, 0.8]] as const) {
      g.rect(x - 10 * s, 300, 20 * s, 22).fill({ color: 0xb5452e }).stroke({ width: 3, color: OUT });
      g.rect(x - 3, 262, 6, 40).fill({ color: 0x7a4a2a });
      g.circle(x, 252 - 6 * s, 28 * s).fill({ color: 0x3f9a4a }).stroke({ width: 3.5, color: OUT });
      g.circle(x - 10 * s, 244 - 6 * s, 12 * s).fill({ color: 0x55b35e });
      g.circle(x - 13 * s, 240 - 6 * s, 5 * s).fill({ color: 0x8ad48e, alpha: 0.8 });
      g.circle(x + 8 * s, 262 - 6 * s, 14 * s).fill({ color: 0x000000, alpha: 0.08 });
      const r = rng(Math.round(x));
      for (let i = 0; i < 5; i++) g.circle(x + (r() - 0.5) * 36 * s, 252 - 6 * s + (r() - 0.5) * 30 * s, 5).fill({ color: 0xf28a2e }).stroke({ width: 1.5, color: OUT });
    }
    // bancada de ferramentas no convés
    g.rect(612, 404, 104, 10).fill({ color: 0x8a5a32 }).stroke({ width: 3, color: OUT });
    g.rect(620, 414, 8, 24).fill({ color: 0x6a4224 });
    g.rect(700, 414, 8, 24).fill({ color: 0x6a4224 });
    g.rect(630, 390, 22, 14).fill({ color: 0x9aa4b0 }).stroke({ width: 2.5, color: OUT }); // morsa
    g.moveTo(668, 404).lineTo(684, 382).stroke({ width: 5, color: 0x7a4a2a, cap: 'round' }); // martelo
    g.rect(676, 376, 18, 9).fill({ color: 0x55555f }).stroke({ width: 2, color: OUT });
    g.circle(700, 396, 8).stroke({ width: 4, color: 0x9aa4b0 }); // engrenagem
    this.back.addChild(g);
  }

  private desenharMastroEVelas() {
    const g = new Graphics();
    // cordas (enxárcias)
    for (const [x, y] of [[600, 406], [660, 406], [1110, 406], [1170, 406]] as const) g.moveTo(880, 120).lineTo(x, y).stroke({ width: 2.5, color: 0x7a5a3a });
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      g.moveTo(880 + (600 - 880) * t, 120 + (406 - 120) * t).lineTo(880 + (660 - 880) * t, 120 + (406 - 120) * t).stroke({ width: 2, color: 0x7a5a3a });
      g.moveTo(880 + (1110 - 880) * t, 120 + (406 - 120) * t).lineTo(880 + (1170 - 880) * t, 120 + (406 - 120) * t).stroke({ width: 2, color: 0x7a5a3a });
    }
    // mastro
    g.rect(868, 52, 24, 390).fill({ color: 0xb07a45 }).stroke({ width: 4, color: OUT });
    g.rect(883, 54, 7, 386).fill({ color: 0x000000, alpha: 0.12 });
    g.moveTo(874, 60).lineTo(874, 430).stroke({ width: 1.5, color: 0xd9a46a, alpha: 0.8 });
    for (const y of [160, 250, 340]) g.rect(865, y, 30, 7).fill({ color: 0x6a6a74 }).stroke({ width: 2.5, color: OUT });
    // vela de giba (triângulo até a proa), num Graphics próprio
    const giba = new Graphics();
    giba.moveTo(896, 92).lineTo(1488, 388).quadraticCurveTo(1250, 360, 1080, 404).quadraticCurveTo(1010, 250, 896, 92).closePath().fill({ color: 0xf7f0de }).stroke({ width: 4, color: OUT, join: 'round' });
    giba.moveTo(1488, 388).quadraticCurveTo(1250, 360, 1080, 404).quadraticCurveTo(1100, 384, 1300, 370).closePath().fill({ color: 0xe0d2b2, alpha: 0.9 });
    giba.moveTo(905, 110).quadraticCurveTo(1000, 240, 1070, 380).stroke({ width: 2, color: 0xe6dac0 });
    this.back.addChild(giba);
    // vergas
    g.roundRect(700, 168, 360, 12, 6).fill({ color: 0x9a6a3a }).stroke({ width: 3.5, color: OUT });
    g.roundRect(724, 382, 312, 11, 5).fill({ color: 0x9a6a3a }).stroke({ width: 3.5, color: OUT });
    // vela principal estufada
    g.moveTo(710, 180).lineTo(1050, 180).bezierCurveTo(1090, 260, 1078, 330, 1028, 382).lineTo(732, 382).bezierCurveTo(682, 330, 670, 260, 710, 180).closePath().fill({ color: 0xfbf6e8 }).stroke({ width: 4.5, color: OUT, join: 'round' });
    // volume: sombra do lado direito e brilho do esquerdo
    g.moveTo(1050, 180).bezierCurveTo(1090, 260, 1078, 330, 1028, 382).lineTo(996, 382).bezierCurveTo(1040, 330, 1052, 260, 1022, 182).closePath().fill({ color: 0xe6d8b8, alpha: 0.95 });
    g.moveTo(716, 192).bezierCurveTo(690, 262, 700, 330, 740, 376).stroke({ width: 4, color: 0xffffff, alpha: 0.8, cap: 'round' });
    // costuras e remendo
    for (const x of [790, 880, 970]) g.moveTo(x, 182).quadraticCurveTo(x + (x - 880) * 0.15, 280, x + (x - 880) * 0.05, 380).stroke({ width: 2, color: 0xe2d6b8 });
    g.roundRect(988, 300, 30, 26, 3).fill({ color: 0xf0e2c0 }).stroke({ width: 2.5, color: OUT });
    this.back.addChild(g);

    // nosso emblema: caveira sorridente com chapéu de palha
    const cx = 880;
    const cy = 288;
    const ossos = new Container();
    for (const ang of [0.6, -0.6]) {
      const o = new Graphics();
      o.roundRect(-58, -7, 116, 14, 7).fill({ color: 0xffffff }).stroke({ width: 3.5, color: OUT });
      for (const sx of [-58, 58]) {
        o.circle(sx, -7, 9).fill({ color: 0xffffff }).stroke({ width: 3.5, color: OUT });
        o.circle(sx, 7, 9).fill({ color: 0xffffff }).stroke({ width: 3.5, color: OUT });
      }
      o.rotation = ang;
      o.position.set(cx, cy + 14);
      ossos.addChild(o);
    }
    this.back.addChild(ossos);
    const caveira = new Graphics();
    caveira.circle(cx, cy, 40).fill({ color: 0xffffff }).stroke({ width: 4, color: OUT });
    caveira.roundRect(cx - 22, cy + 24, 44, 24, 8).fill({ color: 0xffffff }).stroke({ width: 4, color: OUT });
    caveira.ellipse(cx - 15, cy + 4, 9, 11).fill({ color: OUT });
    caveira.ellipse(cx + 15, cy + 4, 9, 11).fill({ color: OUT });
    caveira.poly([cx - 4, cy + 22, cx + 4, cy + 22, cx, cy + 15]).fill({ color: OUT });
    caveira.moveTo(cx - 14, cy + 32).quadraticCurveTo(cx, cy + 42, cx + 14, cy + 32).stroke({ width: 3, color: OUT });
    for (const dx of [-8, 0, 8]) caveira.moveTo(cx + dx, cy + 33).lineTo(cx + dx, cy + 40).stroke({ width: 2, color: OUT });
    // chapéu de palha
    caveira.ellipse(cx, cy - 26, 64, 13).fill({ color: 0xf2c94c }).stroke({ width: 4, color: OUT });
    caveira.moveTo(cx - 34, cy - 28).bezierCurveTo(cx - 34, cy - 72, cx + 34, cy - 72, cx + 34, cy - 28).closePath().fill({ color: 0xf2c94c }).stroke({ width: 4, color: OUT });
    caveira.rect(cx - 34, cy - 40, 68, 11).fill({ color: 0xd93a2b }).stroke({ width: 3, color: OUT });
    for (const dx of [-46, -20, 18, 44]) caveira.moveTo(cx + dx, cy - 22).lineTo(cx + dx + 4, cy - 30).stroke({ width: 2, color: 0xc9a227 });
    this.back.addChild(caveira);

    // cesto da gávea (parte de trás)
    const cesto = new Graphics();
    cesto.ellipse(880, 118, 46, 10).fill({ color: 0x6a4224 }).stroke({ width: 3.5, color: OUT });
    this.back.addChild(cesto);
  }

  private desenharCarneiro() {
    const g = new Graphics();
    // pescoço
    g.moveTo(1470, 400).quadraticCurveTo(1510, 380, 1520, 352).lineTo(1560, 360).quadraticCurveTo(1540, 400, 1500, 420).closePath().fill({ color: 0xf6eedb }).stroke({ width: 4, color: OUT });
    // cachinhos de lã ao redor da cabeça
    const cachos: [number, number, number][] = [
      [1508, 330, 15], [1514, 306, 15], [1530, 290, 15], [1552, 284, 15], [1574, 292, 14], [1588, 312, 13], [1504, 354, 13], [1522, 372, 13],
    ];
    for (const [x, y, r] of cachos) g.circle(x, y, r).fill({ color: 0xfbf7ea }).stroke({ width: 3.5, color: OUT });
    for (const [x, y] of cachos) g.moveTo(x + 6 * Math.cos(0.4), y + 6 * Math.sin(0.4)).arc(x, y, 6, 0.4, 4.5).stroke({ width: 2, color: 0xd9cfb4 });
    // cara
    g.ellipse(1562, 336, 36, 30).fill({ color: 0xf6eedb }).stroke({ width: 4, color: OUT });
    g.ellipse(1596, 346, 22, 19).fill({ color: 0xf6eedb }).stroke({ width: 4, color: OUT });
    g.circle(1606, 340, 3).fill({ color: OUT });
    g.circle(1600, 352, 2.5).fill({ color: OUT });
    g.moveTo(1590, 358).quadraticCurveTo(1600, 364, 1612, 356).stroke({ width: 3, color: OUT });
    g.circle(1572, 326, 7).fill({ color: 0xffffff }).stroke({ width: 3, color: OUT });
    g.circle(1574, 326, 3.5).fill({ color: OUT });
    // chifre enrolado
    g.circle(1538, 330, 20).fill({ color: 0xe0b878 }).stroke({ width: 4, color: OUT });
    g.moveTo(1538 + 13 * Math.cos(0), 330 + 13 * Math.sin(0)).arc(1538, 330, 13, 0, Math.PI * 1.6).stroke({ width: 3, color: 0xa8783a });
    g.moveTo(1538 + 6 * Math.cos(0), 330 + 6 * Math.sin(0)).arc(1538, 330, 6, 0, Math.PI * 1.5).stroke({ width: 3, color: 0xa8783a });
    this.back.addChild(g);
  }

  private desenharLanternas() {
    const g = new Graphics();
    // suportes das lanternas de fora
    g.moveTo(198, 330).lineTo(160, 322).stroke({ width: 4, color: 0x5a3420, cap: 'round' });
    g.poly([1420, 400, 1452, 334, 1462, 334], false).stroke({ width: 4, color: 0x5a3420, cap: 'round', join: 'round' });
    g.moveTo(455, 322).lineTo(455, 372).stroke({ width: 3, color: 0x5a3420 });
    for (const l of LANTERNAS) {
      g.moveTo(l.x, l.y - 22).lineTo(l.x, l.y - 12).stroke({ width: 2, color: OUT });
      g.roundRect(l.x - 9, l.y - 13, 18, 4, 2).fill({ color: 0x3a2a1a });
      g.ellipse(l.x, l.y, 10, 12).fill({ color: l.interna ? 0xffd27a : 0xe8573a }).stroke({ width: 3, color: OUT });
      g.moveTo(l.x - 9, l.y).lineTo(l.x + 9, l.y).stroke({ width: 1.5, color: OUT, alpha: 0.5 });
      g.roundRect(l.x - 6, l.y + 10, 12, 4, 2).fill({ color: 0x3a2a1a });
    }
    this.back.addChild(g);
  }

  private desenharFrente() {
    // frente do cesto da gávea, cobre as pernas de quem está lá em cima
    const g = new Graphics();
    g.moveTo(834, 118).lineTo(842, 162).quadraticCurveTo(880, 172, 918, 162).lineTo(926, 118).quadraticCurveTo(880, 132, 834, 118).closePath().fill({ color: 0x8a5a32 }).stroke({ width: 4, color: OUT, join: 'round' });
    for (const x of [854, 880, 906]) g.moveTo(x, 126).lineTo(x + (x - 880) * 0.1, 166).stroke({ width: 2, color: 0x6a4224 });
    g.moveTo(838, 140).quadraticCurveTo(880, 152, 922, 140).stroke({ width: 2, color: 0x6a4224 });
    this.front.addChild(g);
  }

  // ---------- animações ----------

  update(t: number) {
    const g = this.animado;
    g.clear();
    // fogo do fogão
    const f = 0.7 + Math.sin(t * 12) * 0.15 + Math.sin(t * 19) * 0.1;
    g.ellipse(515, 578, 14 * f, 7).fill({ color: 0xff8a2a, alpha: 0.9 });
    g.ellipse(515, 576, 7 * f, 4).fill({ color: 0xffe066 });
    // vapor da panela
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.6 + i / 3) % 1;
      g.circle(504 + i * 6 + Math.sin(t * 2 + i) * 4, 506 - p * 34, 4 + p * 5).fill({ color: 0xffffff, alpha: 0.5 * (1 - p) });
    }
    // luzinhas dos barris servidores
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 4; j++) {
        const on = Math.sin(t * (3 + i + j) + i * 2 + j) > 0;
        g.circle(604 + i * 34, 704 + j * 16, 3).fill({ color: on ? (j % 2 ? 0x5aff8a : 0x5ad0ff) : 0x2a3a2a });
      }
    }
    // bandeira no topo do mastro
    const b = this.bandeira;
    b.clear();
    b.moveTo(892, 54);
    const pts: number[] = [];
    for (let i = 0; i <= 8; i++) pts.push(892 + i * 7, 54 + Math.sin(t * 5 - i * 0.7) * 3 * (i / 8));
    for (let i = 8; i >= 0; i--) pts.push(892 + i * 7, 84 + Math.sin(t * 5 - i * 0.7) * 3 * (i / 8));
    b.poly(pts).fill({ color: 0x1d1d24 }).stroke({ width: 3, color: OUT });
    b.circle(918, 68 + Math.sin(t * 5 - 3.6) * 1.5, 6).fill({ color: 0xffffff });
    b.rect(866, 40, 28, 14).fill({ color: 0xb07a45 }).stroke({ width: 3, color: OUT });
  }
}
