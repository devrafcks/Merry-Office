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

// vagas dos barcos: duas fileiras no primeiro plano
const VAGAS_BARCO: { x: number; y: number }[] = [
  { x: 200, y: 930 }, { x: 1700, y: 930 }, { x: 490, y: 930 }, { x: 1410, y: 930 }, { x: 790, y: 930 }, { x: 1100, y: 930 },
  { x: 340, y: 1048 }, { x: 1560, y: 1048 }, { x: 640, y: 1048 }, { x: 1260, y: 1048 }, { x: 950, y: 1048 }, { x: 60, y: 1048 },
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
  private gulls = new Gulls();
  private noite = new Graphics();
  private brilhos = new Graphics();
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

  private constructor(private onSelect: (key: string | null) => void) {}

  static async create(el: HTMLElement, onSelect: (key: string | null) => void, horaFixa: number | null): Promise<MerryScene> {
    const s = new MerryScene(onSelect);
    s.horaFixa = horaFixa;
    const app = new Application();
    await app.init({ resizeTo: el, antialias: true, backgroundColor: 0x1b5f9e, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2) });
    s.app = app;
    if (import.meta.env.DEV) (globalThis as any).__PIXI_APP__ = app;
    el.appendChild(app.canvas);
    s.montar();
    return s;
  }

  private montar() {
    const { app, root } = this;
    app.stage.addChild(root);
    this.shipC.addChild(this.ship.view);
    this.shipC.pivot.set(840, AGUA);
    this.shipC.position.set(840, AGUA);
    this.brilhos.blendMode = 'add';
    root.addChild(this.sky.view, this.gulls.view, this.seaBack.view, this.shipC, this.seaFront.view, this.boatsLayer, this.noite, this.brilhos, this.ui);

    // clicar no mar (fora de alguém) fecha a seleção
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('pointertap', (e) => {
      if (e.target === app.stage) this.onSelect(null);
    });

    app.renderer.on('resize', () => this.layout());
    this.layout();
    app.ticker.add((tk) => this.tick(Math.min(tk.deltaMS / 1000, 0.1)));
  }

  private layout() {
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const s = Math.min(w / W, h / H);
    this.root.scale.set(s);
    this.root.position.set((w - W * s) / 2, (h - H * s) / 2);
    this.app.stage.hitArea = this.app.screen;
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
    const porProjeto = new Map<string, Crew[]>();

    for (const c of crew) {
      vistos.add(c.key);
      let ch = this.chars.get(c.key);
      if (c.tipo === 'bot' && c.cfg) {
        if (!ch) {
          ch = new Character(c.key, c.nome, { cor: hex(c.cfg.cor), cabelo: hex(c.cfg.cabelo), pele: peleDe(hashStr(c.cfg.id)), cabeloLongo: c.cfg.cabeloLongo, acessorio: c.cfg.acessorio }, { onTap: (k) => this.onSelect(k) });
          this.chars.set(c.key, ch);
          this.ship.chars.addChild(ch.view);
          this.ui.addChild(ch.ui);
        }
        const i = porLugar.get(c.cfg.lugar) ?? 0;
        porLugar.set(c.cfg.lugar, i + 1);
        const slots = SLOTS[c.cfg.lugar];
        const base = slots[i % slots.length];
        const extra = Math.floor(i / slots.length);
        ch.view.position.set(base.x + extra * 36, base.y);
      } else if (c.sessao) {
        const proj = c.sessao.projeto;
        if (!porProjeto.has(proj)) porProjeto.set(proj, []);
        porProjeto.get(proj)!.push(c);
        if (!ch) {
          const h = hashStr(c.key);
          ch = new Character(c.key, c.nome, { cor: hex(corDoProjeto(proj)), cabelo: CABELOS[h % CABELOS.length], pele: peleDe(h >>> 3), acessorio: 'bandana' }, { pescador: true, onTap: (k) => this.onSelect(k) });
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

    // barcos
    const projetos = [...porProjeto.keys()].sort();
    for (const [nome, b] of this.boats) {
      if (!porProjeto.has(nome)) {
        b.destroy();
        this.boats.delete(nome);
      }
    }
    projetos.forEach((nome, i) => {
      let b = this.boats.get(nome);
      if (!b) {
        b = new Boat(nome, hex(corDoProjeto(nome)));
        this.boats.set(nome, b);
      }
      const vaga = VAGAS_BARCO[i % VAGAS_BARCO.length];
      b.baseX = vaga.x + Math.floor(i / VAGAS_BARCO.length) * 40;
      b.baseY = vaga.y;
      const membros = porProjeto.get(nome)!.map((c) => this.chars.get(c.key)!).filter(Boolean);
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
    this.ship.update(t);

    for (const b of this.boats.values()) b.update(t);
    for (const ch of this.chars.values()) ch.update(t, dt);

    // noite
    const n = this.noite;
    n.clear();
    if (esc > 0.01) n.rect(-1400, -800, W + 2800, H + 1600).fill({ color: 0x0a1640, alpha: esc * 0.45 });

    // brilho das lanternas
    const g = this.brilhos;
    g.clear();
    for (const l of LANTERNAS) {
      const p = this.root.toLocal(this.shipC.toGlobal(l));
      const pisca = 0.9 + Math.sin(t * 9 + l.x) * 0.06 + Math.sin(t * 23 + l.y) * 0.04;
      const forca = (l.interna ? 0.22 + esc * 0.5 : esc * 0.85) * pisca;
      if (forca < 0.02) continue;
      const cor = l.interna ? 0xffb347 : 0xff8a3a;
      for (const [r, a] of [[90, 0.08], [55, 0.14], [28, 0.25]] as const) g.circle(p.x, p.y, r).fill({ color: cor, alpha: a * forca });
    }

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
          const bate = ocupados.some((o) => i.pb.x - w < o.x1 && i.pb.x + w > o.x0 && y - 30 < o.y1 && y + 2 > o.y0);
          if (!bate) break;
          y -= 32;
        }
        i.pb.y = y;
        ocupados.push({ x0: i.pb.x - w, x1: i.pb.x + w, y0: y - 30, y1: y + 2 });
      });
    for (const i of itens) i.ch.placeUi(i.pb, i.pp, !i.ch.key.startsWith('s:'));
  }

  destroy() {
    this.destruida = true;
    this.app?.destroy({ removeView: true }, { children: true });
  }
}
