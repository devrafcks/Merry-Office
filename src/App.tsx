import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildCrew, precisamDeMim } from './data/crew.ts';
import { useAvisos } from './data/useAvisos.ts';
import { useLive } from './data/useLive.ts';
import { MerryScene } from './scene/MerryScene.ts';
import { SidePanel } from './ui/SidePanel.tsx';
import { Summary } from './ui/Summary.tsx';
import { Ticker } from './ui/Ticker.tsx';
import { TopBar } from './ui/TopBar.tsx';
import { Filtros, filtrar, Lista, Quadro, type Filtro, type Visao } from './ui/Views.tsx';

const params = new URLSearchParams(location.search);
const MOCK = params.get('mock') === '1';
const HORA = params.has('hora') ? Number(params.get('hora')) : null;
// links diretos: ?sel=bot:luffy&aba=terminal&resumo=1&foco=1&visao=quadro
const INICIO = {
  sel: params.get('sel'),
  aba: params.get('aba') === 'terminal' ? ('terminal' as const) : ('eventos' as const),
  resumo: params.get('resumo') === '1',
  foco: params.get('foco') === '1',
};
const VISOES: Visao[] = ['navio', 'quadro', 'lista'];
const visaoInicial = (): Visao => {
  const v = (params.get('visao') || localStorage.getItem('merry.visao')) as Visao | null;
  return v && VISOES.includes(v) ? v : 'navio';
};

const ICONE_VISAO: Record<Visao, ReactNode> = {
  navio: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 15h18l-2.5 4.5h-13z" />
      <path d="M12 3v12M12 4l6 8h-6" />
    </svg>
  ),
  quadro: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="11" rx="1.5" />
      <rect x="17" y="4" width="4" height="7" rx="1.5" />
    </svg>
  ),
  lista: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6h12M9 12h12M9 18h12" />
      <circle cx="4.5" cy="6" r="1.2" />
      <circle cx="4.5" cy="12" r="1.2" />
      <circle cx="4.5" cy="18" r="1.2" />
    </svg>
  ),
};
const NOME_VISAO: Record<Visao, string> = { navio: 'Navio', quadro: 'Quadro', lista: 'Lista' };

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
  const [visao, setVisaoState] = useState<Visao>(visaoInicial);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');

  const crew = useMemo(() => (snap ? buildCrew(snap) : []), [snap]);
  const precisam = useMemo(() => precisamDeMim(crew), [crew]);
  const selecionado = crew.find((c) => c.key === sel) ?? null;
  const filtrados = useMemo(() => filtrar(crew, filtro, busca), [crew, filtro, busca]);
  const { avisosLigados, alternarAvisos } = useAvisos(crew, !!snap);

  const setVisao = useCallback((v: Visao) => {
    setVisaoState(v);
    localStorage.setItem('merry.visao', v);
  }, []);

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

  // a cena só desenha quando está na tela (poupa processador)
  useEffect(() => {
    cena.current?.setAtivo(visao === 'navio');
  }, [visao, cenaPronta]);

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

  const posicao = useCallback((key: string) => (visao === 'navio' ? cena.current?.screenPos(key) ?? null : null), [visao]);

  /** Abre alguém no painel (e leva a câmera até a pessoa, na visão do navio). */
  const ir = useCallback(
    (key: string, abaNova: 'eventos' | 'terminal' = 'eventos') => {
      setSel(key);
      setAba(abaNova);
      setResumo(false);
      if (visao === 'navio') cena.current?.focar(key, 200);
    },
    [visao],
  );

  const proximo = useCallback(() => {
    if (precisam.length === 0) {
      avisar('Ninguém precisa de você agora');
      return;
    }
    const i = precisam.findIndex((c) => c.key === sel);
    ir(precisam[(i + 1) % precisam.length].key);
  }, [precisam, sel, avisar, ir]);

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
    ir(alvo.key, 'terminal');
  }, [selecionado, crew, avisar, ir]);

  // atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement)?.closest('input, textarea, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (k === 'p') proximo();
      else if (k === 'm') setResumo((r) => !r);
      else if (k === 't') terminal();
      else if (k === '1') setVisao('navio');
      else if (k === '2') setVisao('quadro');
      else if (k === '3') setVisao('lista');
      else if (visao === 'navio' && (k === '+' || k === '=')) cena.current?.zoomPor(1.25);
      else if (visao === 'navio' && (k === '-' || k === '_')) cena.current?.zoomPor(0.8);
      else if (visao === 'navio' && k === '0') cena.current?.verTudo();
      else if (k === 'escape') {
        if (resumo) setResumo(false);
        else if (sel) setSel(null);
        else cena.current?.verTudo();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [proximo, terminal, resumo, sel, visao, setVisao]);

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
          avisosLigados={avisosLigados}
          onAvisos={alternarAvisos}
        />
      ) : (
        <header className="topbar carregando">
          <span>Içando as velas...</span>
        </header>
      )}

      <main className={`palco visao-${visao} ${selecionado ? 'com-painel' : ''}`}>
        <div className="cena" ref={palco} aria-hidden={visao !== 'navio'} />

        {visao !== 'navio' && (
          <section className="visao" aria-label={NOME_VISAO[visao]}>
            <div className="visao-topo">
              <h1>{visao === 'quadro' ? 'Quadro do bando' : 'Lista da tripulação'}</h1>
              <Filtros filtro={filtro} setFiltro={setFiltro} busca={busca} setBusca={setBusca} total={filtrados.length} />
            </div>
            {visao === 'quadro' ? <Quadro crew={filtrados} agora={agora} sel={sel} onIr={ir} /> : <Lista crew={filtrados} agora={agora} sel={sel} onIr={ir} />}
          </section>
        )}

        <div className="seletor-visao" role="tablist" aria-label="Forma de ver">
          {VISOES.map((v, i) => (
            <button key={v} role="tab" aria-selected={visao === v} onClick={() => setVisao(v)} title={`${NOME_VISAO[v]} (tecla ${i + 1})`}>
              {ICONE_VISAO[v]}
              {NOME_VISAO[v]}
            </button>
          ))}
        </div>

        {conexao === 'offline' && (
          <div className="aviso" role="status">
            Sem conexão com o servidor local. Tentando de novo... Confira com <code>node scripts/autostart.mjs status</code>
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

        {resumo && snap && <Summary snap={snap} crew={crew} precisam={precisam} agora={agora} onClose={() => setResumo(false)} onIr={(k) => ir(k)} />}

        {toast && <div className="toast" role="status">{toast}</div>}

        <Ticker crew={crew} onIr={(k) => ir(k)} />

        {visao === 'navio' && (
          <div className="zoom" role="group" aria-label="Zoom">
            <button onClick={() => cena.current?.zoomPor(0.8)} aria-label="Afastar" title="Afastar (tecla -)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 12h12" />
              </svg>
            </button>
            <button className="tudo" onClick={() => cena.current?.verTudo()} title="Ver o navio inteiro (tecla 0 ou duplo clique)">
              {zoom > 1.02 ? 'ver tudo' : 'role para dar zoom, arraste para mover'}
            </button>
            <button onClick={() => cena.current?.zoomPor(1.25)} aria-label="Aproximar" title="Aproximar (tecla +)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 12h12M12 6v12" />
              </svg>
            </button>
          </div>
        )}
        {MOCK && <div className="selo-demo">modo demo</div>}
      </main>
    </div>
  );
}
