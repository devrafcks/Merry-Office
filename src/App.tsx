import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildCrew, precisamDeMim } from './data/crew.ts';
import { useLive } from './data/useLive.ts';
import { MerryScene } from './scene/MerryScene.ts';
import { SidePanel } from './ui/SidePanel.tsx';
import { Summary } from './ui/Summary.tsx';
import { TopBar } from './ui/TopBar.tsx';

const params = new URLSearchParams(location.search);
const MOCK = params.get('mock') === '1';
const HORA = params.has('hora') ? Number(params.get('hora')) : null;
// links diretos: ?sel=bot:luffy&aba=terminal&resumo=1&foco=1
const INICIO = { sel: params.get('sel'), aba: params.get('aba') === 'terminal' ? ('terminal' as const) : ('eventos' as const), resumo: params.get('resumo') === '1', foco: params.get('foco') === '1' };

export function App() {
  const { snap, conexao, decidir } = useLive(MOCK);
  const palco = useRef<HTMLDivElement>(null);
  const cena = useRef<MerryScene | null>(null);
  const [cenaPronta, setCenaPronta] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [aba, setAba] = useState<'eventos' | 'terminal'>('eventos');
  const [resumo, setResumo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [avisoFechado, setAvisoFechado] = useState(false);
  const [agora, setAgora] = useState(Date.now());
  const [zoom, setZoom] = useState(1);

  const crew = useMemo(() => (snap ? buildCrew(snap) : []), [snap]);
  const precisam = useMemo(() => precisamDeMim(crew), [crew]);
  const selecionado = crew.find((c) => c.key === sel) ?? null;

  // relógio para "há quanto tempo"
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // cria a cena PixiJS uma vez
  useEffect(() => {
    let cancelado = false;
    let instancia: MerryScene | null = null;
    MerryScene.create(palco.current!, (k) => setSel(k), HORA !== null && !Number.isNaN(HORA) ? HORA : null).then((s) => {
      if (cancelado) {
        s.destroy();
        return;
      }
      instancia = s;
      cena.current = s;
      s.onZoom = (z) => setZoom(Math.round(z * 100) / 100);
      setCenaPronta(true);
    });
    return () => {
      cancelado = true;
      instancia?.destroy();
      cena.current = null;
    };
  }, []);

  useEffect(() => {
    if (cenaPronta) cena.current?.update(crew);
  }, [crew, cenaPronta]);

  useEffect(() => {
    cena.current?.setSelected(sel);
  }, [sel, cenaPronta]);

  // aplica os parâmetros da URL uma vez, quando a cena e os dados chegam
  const inicioAplicado = useRef(false);
  useEffect(() => {
    if (inicioAplicado.current || !cenaPronta || !snap) return;
    inicioAplicado.current = true;
    if (INICIO.sel) {
      setSel(INICIO.sel);
      setAba(INICIO.aba);
      if (INICIO.foco) setTimeout(() => cena.current?.focar(INICIO.sel!, 200), 1200);
    }
    if (INICIO.resumo) setResumo(true);
  }, [cenaPronta, snap]);

  // se a pessoa selecionada sumiu, fecha o painel
  useEffect(() => {
    if (sel && snap && !selecionado) setSel(null);
  }, [sel, snap, selecionado]);

  const avisar = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 2600);
  }, []);

  const posicao = useCallback((key: string) => cena.current?.screenPos(key) ?? null, []);

  const proximo = useCallback(() => {
    if (precisam.length === 0) {
      avisar('Ninguém precisa de você agora');
      return;
    }
    const i = precisam.findIndex((c) => c.key === sel);
    const alvo = precisam[(i + 1) % precisam.length];
    setSel(alvo.key);
    cena.current?.focar(alvo.key, 200);
    setAba('eventos');
    setResumo(false);
  }, [precisam, sel, avisar]);

  const terminal = useCallback(() => {
    if (selecionado?.sessao) {
      setAba('terminal');
      return;
    }
    const sessoes = crew.filter((c) => c.tipo === 'sessao');
    if (sessoes.length === 0) {
      avisar('Nenhuma sessão do Claude Code no mar agora');
      return;
    }
    const alvo = sessoes.find((c) => c.estado === 'esperando_voce') ?? sessoes.find((c) => c.estado === 'trabalhando') ?? sessoes[0];
    setSel(alvo.key);
    cena.current?.focar(alvo.key, 200);
    setAba('terminal');
    setResumo(false);
  }, [selecionado, crew, avisar]);

  // atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement)?.closest('input, textarea, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (k === 'p') proximo();
      else if (k === 'm') setResumo((r) => !r);
      else if (k === 't') terminal();
      else if (k === '+' || k === '=') cena.current?.zoomPor(1.25);
      else if (k === '-' || k === '_') cena.current?.zoomPor(0.8);
      else if (k === '0') cena.current?.verTudo();
      else if (k === 'escape') {
        if (resumo) setResumo(false);
        else if (sel) setSel(null);
        else cena.current?.verTudo();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [proximo, terminal, resumo, sel]);

  return (
    <div className="app">
      {snap ? (
        <TopBar
          snap={snap}
          crew={crew}
          precisam={precisam}
          conexao={conexao}
          posicao={posicao}
          onProximo={proximo}
          onResumo={() => setResumo((r) => !r)}
          onTerminal={terminal}
        />
      ) : (
        <header className="topbar">
          <div className="logo">Merry Office<small>içando as velas</small></div>
        </header>
      )}

      <main className="palco">
        <div className="cena" ref={palco} />

        {conexao === 'offline' && (
          <div className="aviso" role="status">
            Sem conexão com o servidor local. Tentando de novo... Ele está rodando? <code>pnpm dev</code>
          </div>
        )}
        {snap && conexao === 'online' && !snap.hooks.instalados && !avisoFechado && (
          <div className="aviso" role="status">
            <span>
              Os hooks do Claude Code ainda não estão instalados, então os estados vêm só dos arquivos de sessão. Para ver tudo ao vivo e aprovar daqui:{' '}
              <code>pnpm hooks:install</code>
            </span>
            <button onClick={() => setAvisoFechado(true)}>ok</button>
          </div>
        )}

        {selecionado && snap && (
          <SidePanel
            key={selecionado.key}
            c={selecionado}
            aba={aba}
            setAba={setAba}
            agora={agora}
            onClose={() => setSel(null)}
            decidir={decidir}
            aprovacaoPeloNavegador={snap.aprovacaoPeloNavegador}
          />
        )}

        {resumo && snap && (
          <Summary
            snap={snap}
            crew={crew}
            precisam={precisam}
            agora={agora}
            onClose={() => setResumo(false)}
            onIr={(k) => {
              setSel(k);
              cena.current?.focar(k, 200);
              setAba('eventos');
              setResumo(false);
            }}
          />
        )}

        {toast && <div className="toast" role="status">{toast}</div>}

        <div className="zoom" role="group" aria-label="Zoom">
          <button onClick={() => cena.current?.zoomPor(0.8)} aria-label="Afastar" title="Afastar (tecla -)">−</button>
          <button className="tudo" onClick={() => cena.current?.verTudo()} title="Ver o navio inteiro (tecla 0 ou duplo clique)">
            {zoom > 1.02 ? 'ver tudo' : 'role para dar zoom'}
          </button>
          <button onClick={() => cena.current?.zoomPor(1.25)} aria-label="Aproximar" title="Aproximar (tecla +)">+</button>
        </div>
        {MOCK && <div className="selo-demo">modo demo</div>}
      </main>
    </div>
  );
}
