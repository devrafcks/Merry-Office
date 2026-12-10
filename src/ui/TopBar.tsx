import type { Snapshot } from '../../shared/types.ts';
import type { Conexao } from '../data/useLive.ts';
import type { Crew } from '../data/crew.ts';
import { fmtTokens, fmtUSD } from './format.tsx';
import { LogPose } from './LogPose.tsx';

interface Props {
  snap: Snapshot;
  crew: Crew[];
  precisam: Crew[];
  conexao: Conexao;
  posicao: (key: string) => { x: number; y: number } | null;
  onProximo: () => void;
  onResumo: () => void;
  onTerminal: () => void;
}

export function TopBar({ snap, crew, precisam, conexao, posicao, onProximo, onResumo, onTerminal }: Props) {
  const trabalhando = crew.filter((c) => c.estado === 'trabalhando' || c.estado === 'pensando').length;
  const esperando = crew.filter((c) => c.estado === 'esperando_voce').length;
  const s = snap.stats;

  const bando = !snap.bando.configurado
    ? { cls: 'meio', txt: 'Bando: Worker não configurado' }
    : snap.bando.online
      ? { cls: 'ok', txt: 'Bando: online' }
      : { cls: 'ruim', txt: `Bando: ${snap.bando.erro || 'offline'}` };
  const hooks = snap.hooks.instalados ? { cls: 'ok', txt: 'Hooks do Claude Code: ok' } : { cls: 'meio', txt: 'Hooks: lendo só os arquivos' };
  const servidor =
    conexao === 'demo'
      ? { cls: 'meio', txt: 'Modo demo' }
      : conexao === 'online'
        ? { cls: 'ok', txt: 'Servidor local: ok' }
        : { cls: 'ruim', txt: 'Servidor local: reconectando' };

  return (
    <header className="topbar">
      <div className="logo">
        <svg width="40" height="40" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#2f8fd0" stroke="#2a1a12" strokeWidth="4" />
          <path d="M10 38 L54 38 Q50 52 32 52 Q14 52 10 38 Z" fill="#e9c48c" stroke="#2a1a12" strokeWidth="3" strokeLinejoin="round" />
          <rect x="30" y="10" width="4" height="28" fill="#b07a45" stroke="#2a1a12" strokeWidth="2" />
          <path d="M35 13 Q50 22 35 34 Z" fill="#fbf6e8" stroke="#2a1a12" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="51" cy="35" r="6" fill="#fbf7ea" stroke="#2a1a12" strokeWidth="2.5" />
        </svg>
        <div>
          Merry Office
          <small>escritório do bando</small>
        </div>
      </div>

      <div className="chips">
        <div className="chip" title={`Entrada ${fmtTokens(s.input)}, saída ${fmtTokens(s.output)}, cache ${fmtTokens(s.cacheWrite + s.cacheRead)}`}>
          <span>Tokens hoje</span>
          <b>{fmtTokens(s.total)}</b>
        </div>
        <div className="chip" title="Estimativa pelo preço da API, a partir dos transcripts do Claude Code">
          <span>Custo hoje</span>
          <b>{fmtUSD(s.custo)}</b>
        </div>
        <div className="chip">
          <span>Trabalhando</span>
          <b>{trabalhando}</b>
        </div>
        <div className={`chip ${esperando > 0 ? 'alerta' : ''}`}>
          <span>Esperando você</span>
          <b>{esperando}</b>
        </div>
        <div className="chip opcional">
          <span>Concluídas</span>
          <b>{s.tarefasConcluidas}</b>
        </div>
      </div>

      <div className="espaco" />

      <div className="status">
        <div className="linha"><i className={`ponto ${servidor.cls}`} />{servidor.txt}</div>
        <div className="linha"><i className={`ponto ${hooks.cls}`} />{hooks.txt}</div>
        <div className="linha"><i className={`ponto ${bando.cls}`} />{bando.txt}</div>
      </div>

      <LogPose alvo={precisam[0] ?? null} total={precisam.length} posicao={posicao} onClick={onProximo} />

      <div className="teclas">
        <button className="tecla" onClick={onProximo} title="Próximo que precisa de você (P)">P</button>
        <button className="tecla" onClick={onResumo} title="Resumo do dia (M)">M</button>
        <button className="tecla" onClick={onTerminal} title="Terminal (T)">T</button>
      </div>
    </header>
  );
}
