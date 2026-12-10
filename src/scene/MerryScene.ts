import { Application, Container, Graphics } from 'pixi.js';
import { horaSP } from '../../shared/time.ts';
import type { Estado } from '../../shared/types.ts';
import { corDoProjeto, type Crew } from '../data/crew.ts';
import { Boat } from './boat.ts';
import { Character, peleDe } from './character.ts';
import { Gulls } from './fx.ts';
import { SeaBack, SeaFront } from './sea.ts';
import { LANTERNAS, Ship, SLOTS } from './ship.ts';
import { Sky } from './sky.ts';
import { AGUA, escuridao, H, hashStr, hex, W } from './util.ts';

const CABELOS = [0x1d1d24, 0x5a3a22, 0xc98a3a, 0x8a2a2a, 0x3a3a5a, 0xe8d8a8];

/** tamanho dos tripulantes do Merry */
const ESCALA_BORDO = 1.3;

/** região que precisa caber na tela no zoom normal (navio + barcos) */
const FOCO = { x: 120, y: 20, w: 1720, h: 1060 };
/** até onde dá para arrastar a câmera (céu e mar continuam além do navio) */
const LIVRE = { x: -420, y: -260, w: 2760, h: 1560 };
const ZOOM_MIN = 0.7;
const ZOOM_MAX = 3.2;

// vagas dos barcos: duas fileiras no primeiro plano
const VAGAS_BARCO: { x: number; y: number }[] = [
  { x: 260, y: 930 }, { x: 1660, y: 930 }, { x: 560, y: 930 }, { x: 1360, y: 930 }, { x: 860, y: 930 }, { x: 1110, y: 930 },
  { x: 410, y: 1050 }, { x: 1510, y: 1050 }, { x: 710, y: 1050 }, { x: 1210, y: 1050 }, { x: 960, y: 1050 }, { x: 1760, y: 1050 },
];

export class MerryScene {
  private app!: Application;
  private root = new Container();
  private sky = new Sky();
  private seaBack = new SeaBack();
  private shipC = new Container();
  private ship = new Ship();
  private seaFront = new SeaFront();
  private boatsLayer = new Container();
  private espumaCasco = new Graphics();
  private gulls = new Gulls();
  private noite = new Graphics();
  private brilhos = new Graphics();
  /** acompanha o balanço do navio para o brilho das lanternas não precisar ser redesenhado */
  private brilhosC = new Container();
  private escDesenhada = -1;
  private espumaFixa = false;
  private quadro = 0;
  private ui = new Container();
  private chars = new Map<string, Character>();
  private boats = new Map<string, Boat>();
  private anterior = new Map<string, Estado>();
  private selecionado: string | null = null;
  private t = 0;
  private horaFixa: number | null = null;
  private hora = horaSP();
  private ultimaHora = -1;
  private destruida = false;

  // câmera
  private ajuste = 1;
  private zoom = 1;
  private zoomAlvo = 1;
  private cam = { x: FOCO.x + FOCO.w / 2, y: FOCO.y + FOCO.h / 2 };
  private camAlvo = { ...this.cam };
  private arrasto: { x: number; y: number; cx: number; cy: number; moveu: boolean } | null = null;
  private acabouDeArrastar = false;
  private limpezaDom: (() => void)[] = [];
  onZoom?: (zoom: number) => void;

  private constructor(private onSelect: (key: string | null) => void) {}

  static async create(el: HTMLElement, onSelect: (key: string | null) => void, horaFixa: number | null): Promise<MerryScene> {
    const s = new MerryScene(onSelect);
    s.horaFixa = horaFixa;
    const app = new Application();
    await app.init({
      resizeTo: el,
      antialias: true,
      backgroundColor: 0x1b5f9e,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 1.5),
      powerPreference: 'high-performance',
    });
    s.app = app;
    if (import.meta.env.DEV) (globalThis as any).__PIXI_APP__ = app;
    el.appendChild(app.canvas);
    s.montar();
    return s;
  }

  private selecionar(key: string | null) {
    if (this.acabouDeArrastar) return;
    this.onSelect(key);
  }

  private montar() {
    const { app, root } = this;
    app.ticker.maxFPS = 45;
    app.stage.addChild(root);
    this.shipC.addChild(this.ship.view);
    this.shipC.pivot.set(840, AGUA);
    this.shipC.position.set(840, AGUA);
    this.brilhos.blendMode = 'add';
    root.addChild(this.sky.view, this.gulls.view, this.seaBack.view, this.shipC, this.seaFront.view, this.espumaCasco, this.boatsLayer, this.noite, this.brilhosC, this.ui);
    this.brilhosC.addChild(this.brilhos);
    this.brilhosC.pivot.set(840, AGUA);

    // clicar no mar (fora de alguém) fecha a seleção
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('pointertap', (e) => {
      if (e.target === app.stage) this.selecionar(null);
    });

    this.ligarCamera(app.canvas);
    app.renderer.on('resize', () => this.layout());
    this.layout();
    app.ticker.add((tk) => this.tick(Math.min(tk.deltaMS / 1000, 0.1)));
  }

  // ---------- câmera: zoom com a roda, arrastar para mover ----------

  private ligarCamera(canvas: HTMLCanvasElement) {
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const fator = Math.exp(-e.deltaY * 0.0016);
      this.zoomEm(this.zoomAlvo * fator, e.offsetX, e.offsetY);
    };
    const desce = (e: PointerEvent) => {
      if (e.button !== 0) return;
      this.arrasto = { x: e.clientX, y: e.clientY, cx: this.camAlvo.x, cy: this.camAlvo.y, moveu: false };
    };
    const move = (e: PointerEvent) => {
      const a = this.arrasto;
      if (!a) return;
      const dx = e.clientX - a.x;
      const dy = e.clientY - a.y;
      if (!a.moveu && Math.hypot(dx, dy) < 6) return;
      a.moveu = true;
      canvas.style.cursor = 'grabbing';
      const s = this.ajuste * this.zoom;
      this.camAlvo = this.limitar({ x: a.cx - dx / s, y: a.cy - dy / s }, this.zoomAlvo);
      this.cam = { ...this.camAlvo };
    };
    const sobe = () => {
      if (this.arrasto?.moveu) {
        // o clique que termina um arrasto não seleciona ninguém
        this.acabouDeArrastar = true;
        setTimeout(() => (this.acabouDeArrastar = false), 0);
      }
      this.arrasto = null;
      canvas.style.cursor = '';
    };
    const duplo = () => this.verTudo();
    canvas.addEventListener('wheel', roda, { passive: false });
    canvas.addEventListener('pointerdown', desce);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', sobe);
    canvas.addEventListener('dblclick', duplo);
    this.limpezaDom.push(() => {
      canvas.removeEventListener('wheel', roda);
      canvas.removeEventListener('pointerdown', desce);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', sobe);
      canvas.removeEventListener('dblclick', duplo);
    });
  }

  private limitar(c: { x: number; y: number }, zoom: number) {
    const s = this.ajuste * zoom;
    const meiaW = this.app.screen.width / (2 * s);
    const meiaH = this.app.screen.height / (2 * s);
    const lim = (v: number, ini: number, tam: number, meia: number) => (tam <= meia * 2 ? ini + tam / 2 : Math.min(Math.max(v, ini + meia), ini + tam - meia));
    return { x: lim(c.x, LIVRE.x, LIVRE.w, meiaW), y: lim(c.y, LIVRE.y, LIVRE.h, meiaH) };
  }

  /** Zoom mantendo o ponto (sx, sy) da tela parado. */
  private zoomEm(novo: number, sx: number, sy: number) {
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, novo));
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const sAntes = this.ajuste * this.zoomAlvo;
    const mundo = { x: this.camAlvo.x + (sx - w / 2) / sAntes, y: this.camAlvo.y + (sy - h / 2) / sAntes };
    const sDepois = this.ajuste * z;
    this.zoomAlvo = z;
    this.camAlvo = this.limitar({ x: mundo.x - (sx - w / 2) / sDepois, y: mundo.y - (sy - h / 2) / sDepois }, z);
  }

  zoomPor(fator: number) {
    this.zoomEm(this.zoomAlvo * fator, this.app.screen.width / 2, this.app.screen.height / 2);
  }

  verTudo() {
    this.zoomAlvo = 1;
    this.camAlvo = this.limitar({ x: FOCO.x + FOCO.w / 2, y: FOCO.y + FOCO.h / 2 }, 1);
  }

  /** Aproxima a câmera de alguém (usado pela tecla P e pela lista do resumo). */
  focar(key: string, deslocTela = 0) {
    const ch = this.chars.get(key);
    if (!ch || !ch.view.parent || !ch.view.visible) return;
    const p = this.root.toLocal(ch.view.toGlobal({ x: 0, y: -50 }));
    this.zoomAlvo = Math.max(this.zoomAlvo, 1.9);
    // deslocTela: px para a direita, para o personagem não ficar atrás do painel
    this.camAlvo = this.limitar({ x: p.x + deslocTela / (this.ajuste * this.zoomAlvo), y: p.y }, this.zoomAlvo);
  }

  private layout() {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    this.ajuste = Math.min(w / FOCO.w, h / FOCO.h);
    this.app.stage.hitArea = this.app.screen;
    this.camAlvo = this.limitar(this.camAlvo, this.zoomAlvo);
    this.cam = this.limitar(this.cam, this.zoom);
    this.aplicarCamera();
  }

  private aplicarCamera() {
    const s = this.ajuste * this.zoom;
    this.root.scale.set(s);
    this.root.position.set(this.app.screen.width / 2 - this.cam.x * s, this.app.screen.height / 2 - this.cam.y * s);
  }

  /** Pausa o desenho quando outra visualização está na tela. */
  setAtivo(ativo: boolean) {
    if (!this.app || this.destruida) return;
    this.app.canvas.style.visibility = ativo ? '' : 'hidden';
    if (ativo) {
      this.app.ticker.start();
      this.layout();
    } else {
      this.app.ticker.stop();
    }
  }

  setHoraFixa(h: number | null) {
    this.horaFixa = h;
    this.ultimaHora = -1;
  }

  // ---------- dados ----------

  update(crew: Crew[]) {
    if (this.destruida) return;
    const vistos = new Set<string>();
    const porLugar = new Map<string, number>();
    const porBarco = new Map<string, { rotulo: string; cor: string; crew: Crew[] }>();

    for (const c of crew) {
      vistos.add(c.key);
      let ch = this.chars.get(c.key);
      if (c.tipo === 'bot' && c.cfg) {
        if (!ch) {
          ch = new Character(c.key, c.nome, { cor: hex(c.cfg.cor), cabelo: hex(c.cfg.cabelo), pele: peleDe(hashStr(c.cfg.id)), cabeloLongo: c.cfg.cabeloLongo, acessorio: c.cfg.acessorio }, { onTap: (k) => this.selecionar(k) });
          ch.view.scale.set(ESCALA_BORDO);
          this.chars.set(c.key, ch);
          this.ship.chars.addChild(ch.view);
          this.ui.addChild(ch.ui);
        }
        const i = porLugar.get(c.cfg.lugar) ?? 0;
        porLugar.set(c.cfg.lugar, i + 1);
        const slots = SLOTS[c.cfg.lugar] ?? SLOTS.conves;
        const base = slots[i % slots.length];
        const extra = Math.floor(i / slots.length);
        ch.view.position.set(base.x + extra * 46, base.y);
      } else if (c.sessao) {
        const conta = c.sessao.conta || 'principal';
        const chave = `${conta}/${c.sessao.projeto}`;
        if (!porBarco.has(chave)) {
          porBarco.set(chave, { rotulo: conta === 'principal' ? c.sessao.projeto : `${c.sessao.projeto} · ${conta}`, cor: corDoProjeto(c.sessao.projeto), crew: [] });
        }
        porBarco.get(chave)!.crew.push(c);
        if (!ch) {
          const h = hashStr(c.key);
          ch = new Character(c.key, c.nome, { cor: hex(corDoProjeto(c.sessao.projeto)), cabelo: CABELOS[h % CABELOS.length], pele: peleDe(h >>> 3), acessorio: 'bandana' }, { pescador: true, onTap: (k) => this.selecionar(k) });
          this.chars.set(c.key, ch);
          this.ui.addChild(ch.ui);
        }
      }
      if (!ch) continue;
      const antes = this.anterior.get(c.key);
      if (antes !== undefined && antes !== 'terminou' && c.estado === 'terminou') this.pedirJornal(ch);
      this.anterior.set(c.key, c.estado);
      ch.setEstado(c.estado, c.acao);
      ch.setSelected(c.key === this.selecionado);
    }

    // barcos (um por projeto de cada conta)
    const chaves = [...porBarco.keys()].sort();
    for (const [chave, b] of this.boats) {
      if (!porBarco.has(chave)) {
        b.destroy();
        this.boats.delete(chave);
      }
    }
    chaves.forEach((chave, i) => {
      const info = porBarco.get(chave)!;
      let b = this.boats.get(chave);
      if (!b) {
        b = new Boat(info.rotulo, hex(info.cor));
        b.view.scale.set(1.1);
        this.boats.set(chave, b);
      }
      const vaga = VAGAS_BARCO[i % VAGAS_BARCO.length];
      b.baseX = vaga.x + Math.floor(i / VAGAS_BARCO.length) * 50;
      b.baseY = vaga.y;
      const membros = info.crew.map((c) => this.chars.get(c.key)!).filter(Boolean);
      for (const m of membros) if (m.view.parent !== b.crew) b.crew.addChild(m.view);
      b.membros = membros;
      b.arrumar();
    });
    // fileira de trás desenhada primeiro
    const ordem = [...this.boats.values()].sort((a, b) => a.baseY - b.baseY);
    ordem.forEach((b, i) => {
      if (b.view.parent !== this.boatsLayer) this.boatsLayer.addChild(b.view);
      this.boatsLayer.setChildIndex(b.view, i);
    });

    // quem saiu
    for (const [key, ch] of this.chars) {
      if (!vistos.has(key)) {
        ch.destroy();
        this.chars.delete(key);
        this.anterior.delete(key);
      }
    }
  }

  private pedirJornal(ch: Character) {
    if (!ch.view.parent) return;
    const g = ch.view.toGlobal({ x: 0, y: -10 });
    this.gulls.entregar(this.root.toLocal(g));
  }

  setSelected(key: string | null) {
    this.selecionado = key;
    for (const [k, ch] of this.chars) ch.setSelected(k === key);
  }

  /** Posição do personagem na tela (px da janela), para a Log Pose. */
  screenPos(key: string): { x: number; y: number } | null {
    const ch = this.chars.get(key);
    if (!ch || !ch.view.parent || !ch.view.visible) return null;
    const g = ch.view.toGlobal({ x: 0, y: -50 });
    const r = this.app.canvas.getBoundingClientRect();
    return { x: r.left + g.x, y: r.top + g.y };
  }

  // ---------- quadro a quadro ----------

  private tick(dt: number) {
    this.t += dt;
    const t = this.t;

    // câmera suave
    const k = 1 - Math.exp(-dt * 9);
    const zoomAntes = this.zoom;
    this.zoom += (this.zoomAlvo - this.zoom) * k;
    this.cam.x += (this.camAlvo.x - this.cam.x) * k;
    this.cam.y += (this.camAlvo.y - this.cam.y) * k;
    this.aplicarCamera();
    if (Math.abs(zoomAntes - this.zoom) > 0.001 || (this.onZoom && t < 0.2)) this.onZoom?.(this.zoomAlvo);

    const agoraH = this.horaFixa ?? horaSP();
    if (Math.abs(agoraH - this.ultimaHora) > 0.02) {
      this.hora = agoraH;
      this.ultimaHora = agoraH;
      this.sky.setHora(agoraH);
    }
    const esc = escuridao(this.hora);

    this.sky.update(t, dt);
    this.gulls.update(t, dt);
    this.seaBack.update(t);
    this.seaFront.update(t);

    // o Merry balança com as ondas
    this.shipC.rotation = Math.sin(t * 0.55) * 0.011 + Math.sin(t * 1.3) * 0.003;
    this.shipC.y = AGUA + Math.sin(t * 0.8) * 4;
    if (this.quadro++ % 3 === 0) this.ship.update(t);

    // reflexo escuro e espuma onde o casco encosta na água
    const ec = this.espumaCasco;
    if (!this.espumaFixa) {
      this.espumaFixa = true;
      const pts: number[] = [330, AGUA + 6];
      for (let x = 330; x <= 1420; x += 30) pts.push(x, AGUA + 30 + Math.sin(x * 0.03) * 6);
      pts.push(1420, AGUA + 6);
      ec.poly(pts).fill({ color: 0x0b2a4a, alpha: 0.22 });
      for (let i = 0; i < 26; i++) {
        const x = 340 + i * 43;
        ec.ellipse(x, AGUA + 2 + Math.sin(x * 0.018) * 5, 15 + (i % 3) * 4, 4).fill({ color: 0xffffff, alpha: 0.75 });
      }
    }
    ec.x = Math.sin(t * 1.1) * 7;
    ec.y = Math.sin(t * 1.6) * 2.5;

    for (const b of this.boats.values()) b.update(t);
    for (const ch of this.chars.values()) ch.update(t, dt);

    // noite
    // noite e brilho das lanternas: redesenha só quando o céu escurece ou clareia de verdade
    if (Math.abs(esc - this.escDesenhada) > 0.02) {
      this.escDesenhada = esc;
      const n = this.noite;
      n.clear();
      if (esc > 0.01) n.rect(-1400, -800, W + 2800, H + 1600).fill({ color: 0x0a1640, alpha: esc * 0.45 });
      const g = this.brilhos;
      g.clear();
      for (const l of LANTERNAS) {
        const forca = l.interna ? 0.22 + esc * 0.5 : esc * 0.85;
        if (forca < 0.02) continue;
        const cor = l.interna ? 0xffb347 : 0xff8a3a;
        for (const [r, a] of [[90, 0.08], [55, 0.14], [28, 0.25]] as const) g.circle(l.x, l.y, r).fill({ color: cor, alpha: a * forca });
      }
    }
    this.brilhosC.position.copyFrom(this.shipC.position);
    this.brilhosC.rotation = this.shipC.rotation;
    this.brilhosC.alpha = 0.92 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03;

    // balões e nomes seguem os personagens, sem um cobrir o outro
    const itens: { ch: Character; pb: { x: number; y: number }; pp: { x: number; y: number } }[] = [];
    for (const ch of this.chars.values()) {
      if (!ch.view.parent || !ch.view.visible) {
        ch.ui.visible = false;
        continue;
      }
      ch.ui.visible = true;
      const pb = this.ui.toLocal(ch.view.toGlobal(ch.pontoBalao));
      const pp = this.ui.toLocal(ch.view.toGlobal({ x: 0, y: 0 }));
      itens.push({ ch, pb, pp });
    }
    const ocupados: { x0: number; x1: number; y0: number; y1: number }[] = [];
    itens
      .filter((i) => i.ch.larguraBalao > 0)
      .sort((a, b) => b.pb.y - a.pb.y || a.pb.x - b.pb.x)
      .forEach((i) => {
        const w = i.ch.larguraBalao / 2 + 4;
        let y = i.pb.y;
        for (let tentativa = 0; tentativa < 6; tentativa++) {
          const bate = ocupados.some((o) => i.pb.x - w < o.x1 && i.pb.x + w > o.x0 && y - 36 < o.y1 && y + 2 > o.y0);
          if (!bate) break;
          y -= 38;
        }
        i.pb.y = y;
        ocupados.push({ x0: i.pb.x - w, x1: i.pb.x + w, y0: y - 36, y1: y + 2 });
      });
    for (const i of itens) i.ch.placeUi(i.pb, i.pp, !i.ch.key.startsWith('s:'));
  }

  destroy() {
    this.destruida = true;
    for (const f of this.limpezaDom) f();
    this.app?.destroy({ removeView: true }, { children: true });
  }
}
