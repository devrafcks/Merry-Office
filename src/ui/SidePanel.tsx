import { useState } from 'react';
import { ESTADO_LABEL } from '../../shared/types.ts';
import { haQuanto } from '../../shared/time.ts';
import { corDoProjeto, type Crew } from '../data/crew.ts';
import { acaoLegivel, fmtDiaHora, fmtDuracao, fmtQuando, iniciais } from './format.tsx';
import { Terminal } from './Terminal.tsx';

interface Props {
  c: Crew;
  aba: 'eventos' | 'terminal';
  setAba: (a: 'eventos' | 'terminal') => void;
  agora: number;
  onClose: () => void;
  decidir: (id: string, d: 'allow' | 'deny') => Promise<string | null>;
  aprovacaoPeloNavegador: boolean;
  remover: (id: string) => Promise<string | null>;
}

export function SidePanel({ c, aba, setAba, agora, onClose, decidir, aprovacaoPeloNavegador, remover }: Props) {
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [erroRemover, setErroRemover] = useState<string | null>(null);
  const idBot = c.tipo === 'bot' ? c.key.replace(/^bot:/, '') : null;

  async function tirarDoNavio() {
    if (!idBot) return;
    if (!confirmar) {
      setConfirmar(true);
      return;
    }
    const e = await remover(idBot);
    if (e) setErroRemover(e);
    else onClose();
  }
  const [enviando, setEnviando] = useState(false);
  const s = c.sessao;
  const cor = c.cfg?.cor ?? (s ? corDoProjeto(s.projeto) : '#8a5a32');
  const pendente = s?.pendente;

  async function responder(d: 'allow' | 'deny') {
    if (!pendente) return;
    setEnviando(true);
    setErro(await decidir(pendente.id, d));
    setEnviando(false);
  }

  const restante = pendente ? Math.max(0, Math.round((new Date(pendente.expira).getTime() - agora) / 1000)) : 0;
  const total = pendente ? Math.max(1, (new Date(pendente.expira).getTime() - new Date(pendente.criado).getTime()) / 1000) : 1;

  return (
    <aside className="painel" aria-label={`Detalhes de ${c.nome}`} style={{ ['--cor' as string]: cor, ['--estado' as string]: `var(--${c.estado})` }}>
      <header className="painel-topo">
        <div className="avatar">
          {iniciais(c.nome)}
          <i className="ponto-estado" />
        </div>
        <div className="identidade">
          <h2>{c.nome}</h2>
          <div className="funcao">{c.funcao}</div>
        </div>
        <button className="fechar" onClick={onClose} aria-label="Fechar painel (Esc)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <div className="corpo-painel">
        <section className="agora-card">
          <div className="agora-linha">
            <span className="estado-pill">
              <i />
              {ESTADO_LABEL[c.estado]}
            </span>
            <span className="cronometro" title={`Nesse estado desde ${fmtDiaHora(c.desde, agora)}`}>
              {fmtDuracao(c.desde, agora)}
            </span>
          </div>
          <p className="agora-acao">{acaoLegivel(c.acao, c.estado)}</p>
          {c.tarefa && (
            <div className="agora-tarefa">
              <span>Tarefa</span>
              {c.tarefa}
            </div>
          )}
        </section>

        {pendente && (
          <section className="pedido">
            <div className="pedido-topo">
              <h3>Pedido de permissão</h3>
              <span className="pedido-tool">{pendente.tool}</span>
            </div>
            <pre>{pendente.resumo}</pre>
            <div className="botoes">
              <button className="btn aprovar" disabled={enviando} onClick={() => responder('allow')}>Aprovar</button>
              <button className="btn negar" disabled={enviando} onClick={() => responder('deny')}>Negar</button>
            </div>
            <div className="prazo-barra" aria-hidden="true">
              <i style={{ width: `${(restante / total) * 100}%` }} />
            </div>
            <div className="prazo">
              {restante > 0 ? `Volta para o terminal em ${restante} s se você não responder.` : 'O pedido voltou para o terminal.'}
            </div>
            {erro && <div className="prazo erro">{erro}</div>}
          </section>
        )}
        {s && !pendente && c.estado === 'esperando_voce' && (
          <p className="dica">
            {aprovacaoPeloNavegador
              ? 'Essa sessão está esperando você no terminal do Claude Code. Os próximos pedidos de permissão aparecem aqui para aprovar, desde que esta aba esteja aberta.'
              : 'Essa sessão está esperando você no terminal do Claude Code. A aprovação pelo navegador está desligada (MERRY_APPROVAL_TIMEOUT_S=0).'}
          </p>
        )}

        <div className="infos">
          <div className="info">
            <span>Último sinal</span>
            <b>{haQuanto(c.atualizado, agora)}</b>
          </div>
          <div className="info">
            <span>Nesse estado desde</span>
            <b>{fmtDiaHora(c.desde, agora)}</b>
          </div>
          {s && (
            <>
              <div className="info">
                <span>Barco</span>
                <b>{s.projeto}</b>
              </div>
              <div className="info">
                <span>{s.conta && s.conta !== 'principal' ? 'Conta' : 'Fonte'}</span>
                <b>{s.conta && s.conta !== 'principal' ? s.conta : s.viaHooks ? 'ao vivo (hooks)' : 'arquivos locais'}</b>
              </div>
              <div className="info largo">
                <span>Pasta</span>
                <code>{s.cwd || 'desconhecida'}</code>
              </div>
            </>
          )}
        </div>

        {s ? (
          <div className="segmentos" role="tablist" aria-label="Ver">
            <button role="tab" aria-selected={aba === 'eventos'} onClick={() => setAba('eventos')}>Linha do tempo</button>
            <button role="tab" aria-selected={aba === 'terminal'} onClick={() => setAba('terminal')}>Terminal</button>
          </div>
        ) : (
          <h4 className="titulo-lista">Linha do tempo</h4>
        )}

        {s && aba === 'terminal' ? (
          <Terminal linhas={s.terminal} />
        ) : c.eventos.length === 0 ? (
          <div className="vazio">Nenhum evento ainda.</div>
        ) : (
          <ol className="timeline">
            {c.eventos.slice(0, 50).map((e, i) => (
              <li key={i} style={{ ['--ev' as string]: `var(--${e.estado})` }}>
                <i className="bolinha" />
                <div>
                  <div className="ev-acao">{acaoLegivel(e.acao, e.estado)}</div>
                  <div className="ev-meta">
                    {ESTADO_LABEL[e.estado]} · {fmtQuando(e.ts, agora)}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
        {idBot && (
          <div className="remover">
            <button className={confirmar ? 'confirmar' : ''} onClick={tirarDoNavio} onBlur={() => setConfirmar(false)}>
              {confirmar ? `Confirmar: tirar ${c.nome} do navio` : 'Remover do navio'}
            </button>
            <p>{erroRemover ?? 'Some daqui e do Worker. Se o bot mandar status de novo, ele volta.'}</p>
          </div>
        )}
      </div>
    </aside>
  );
}
