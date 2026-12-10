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
      else if (k === 'escape') {
        if (resumo) setResumo(false);
        else setSel(null);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [proximo, terminal, resumo]);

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
              setAba('eventos');
              setResumo(false);
            }}
          />
        )}

        {toast && <div className="toast" role="status">{toast}</div>}

        <div className="legenda" aria-hidden="true">
          <span><kbd>P</kbd>próximo que precisa de você</span>
          <span><kbd>M</kbd>resumo do dia</span>
          <span><kbd>T</kbd>terminal</span>
          {MOCK && <span>modo demo</span>}
        </div>
      </main>
    </div>
  );
}
