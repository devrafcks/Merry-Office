import type { Snapshot } from '../../shared/types.ts';
import type { Crew } from '../data/crew.ts';
import type { Conexao } from '../data/useLive.ts';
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
  avisosLigados: boolean;
  onAvisos: () => void;
}

const Icone = {
  proximo: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5 13 13l-4.5 2.5L11 11z" />
    </svg>
  ),
  resumo: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 4h10a2 2 0 0 1 2 2v14l-3-2-3 2-3-2-3 2V4z" />
      <path d="M9 9h6M9 13h4" />
    </svg>
  ),
  sino: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </svg>
  ),
  semSino: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16" />
    </svg>
  ),
  terminal: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m7 10 3 2-3 2M12 15h5" />
    </svg>
  ),
};

/** Só aparece quando alguma conexão está com problema. */
function problema(snap: Snapshot, conexao: Conexao): string | null {
  if (conexao === 'offline') return 'Servidor local desconectado';
  if (conexao === 'demo') return null;
  if (snap.bando.configurado && !snap.bando.online) return `Bando: ${snap.bando.erro || 'offline'}`;
  return null;
}

export function TopBar({ snap, crew, precisam, conexao, posicao, onProximo, onResumo, onTerminal, avisosLigados, onAvisos }: Props) {
  const trabalhando = crew.filter((c) => c.estado === 'trabalhando' || c.estado === 'pensando').length;
  const esperando = crew.filter((c) => c.estado === 'esperando_voce').length;
  const aviso = problema(snap, conexao);

  return (
    <header className="topbar">
      <div className="contadores">
        <div className="contador trabalhando" title="Agentes trabalhando ou pensando agora">
          <b>{trabalhando}</b>
          <span>trabalhando</span>
        </div>
        <button className={`contador esperando ${esperando > 0 ? 'ativo' : ''}`} onClick={onProximo} title="Ir para quem está esperando você (P)">
          <b>{esperando}</b>
          <span>esperando você</span>
        </button>
        {aviso && (
          <button className="aviso-conexao" onClick={onResumo} title="Ver detalhes no resumo (M)">
            {aviso}
          </button>
        )}
      </div>

      <LogPose alvo={precisam[0] ?? null} total={precisam.length} posicao={posicao} onClick={onProximo} />

      <nav className="acoes" aria-label="Atalhos">
        <button onClick={onProximo} title="Próximo que precisa de você (tecla P)">
          {Icone.proximo}
          Próximo
          <kbd>P</kbd>
        </button>
        <button onClick={onResumo} title="Resumo do dia (tecla M)">
          {Icone.resumo}
          Diário
          <kbd>M</kbd>
        </button>
        <button onClick={onTerminal} title="Terminal de uma sessão do Claude Code (tecla T)">
          {Icone.terminal}
          Terminal
          <kbd>T</kbd>
        </button>
        <button
          className={`so-icone ${avisosLigados ? 'ligado' : ''}`}
          onClick={onAvisos}
          aria-pressed={avisosLigados}
          aria-label={avisosLigados ? 'Desligar avisos' : 'Ligar avisos'}
          title={avisosLigados ? 'Avisos ligados: som e notificação quando alguém precisar de você' : 'Ligar avisos (som e notificação quando alguém precisar de você)'}
        >
          {avisosLigados ? Icone.sino : Icone.semSino}
        </button>
      </nav>
    </header>
  );
}
