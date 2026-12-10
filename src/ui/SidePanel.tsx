import { useState } from 'react';
import { haQuanto } from '../../shared/time.ts';
import { corDoProjeto, type Crew } from '../data/crew.ts';
import { fmtHora, fmtTokens, fmtUSD, iniciais, Selo } from './format.tsx';
import { Terminal } from './Terminal.tsx';

interface Props {
  c: Crew;
  aba: 'eventos' | 'terminal';
  setAba: (a: 'eventos' | 'terminal') => void;
  agora: number;
  onClose: () => void;
  decidir: (id: string, d: 'allow' | 'deny') => Promise<string | null>;
  aprovacaoPeloNavegador: boolean;
}

export function SidePanel({ c, aba, setAba, agora, onClose, decidir, aprovacaoPeloNavegador }: Props) {
  const [erro, setErro] = useState<string | null>(null);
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

  return (
    <aside className="painel" aria-label={`Detalhes de ${c.nome}`}>
      <header>
        <div className="avatar" style={{ background: cor }}>{iniciais(c.nome)}</div>
        <div style={{ minWidth: 0 }}>
          <h2>{c.nome}</h2>
          <div className="funcao">{c.funcao}</div>
          <div style={{ marginTop: 6 }}>
            <Selo estado={c.estado} />
          </div>
        </div>
        <button className="fechar" onClick={onClose} aria-label="Fechar painel">×</button>
      </header>

      <div className="corpo-painel">
        {pendente && (
          <div className="pedido">
            <h3>Pedindo permissão: {pendente.tool}</h3>
            <pre>{pendente.resumo}</pre>
            <div className="botoes">
              <button className="btn aprovar" disabled={enviando} onClick={() => responder('allow')}>Aprovar</button>
              <button className="btn negar" disabled={enviando} onClick={() => responder('deny')}>Negar</button>
            </div>
            <div className="prazo">
              {restante > 0 ? `Se você não responder em ${restante} s, o pedido volta para o terminal.` : 'O pedido voltou para o terminal.'}
              {erro && <div style={{ color: 'var(--vermelho)', marginTop: 4 }}>{erro}</div>}
            </div>
          </div>
        )}
        {s && !pendente && c.estado === 'esperando_voce' && (
          <p className="vazio" style={{ opacity: 0.85 }}>
            {aprovacaoPeloNavegador
              ? 'Esperando você no terminal do Claude Code. Com os hooks instalados e esta aba aberta, os próximos pedidos de permissão aparecem aqui para aprovar.'
              : 'Esperando você no terminal do Claude Code. A aprovação pelo navegador está desligada (MERRY_APPROVAL_TIMEOUT_S=0).'}
          </p>
        )}

        <dl className="grade">
          <dt>Ação</dt>
          <dd>{c.acao || 'nada no momento'}</dd>
          <dt>Tarefa</dt>
          <dd>{c.tarefa || 'sem título'}</dd>
          <dt>Nesse estado</dt>
          <dd>{haQuanto(c.desde, agora).replace(/^há /, '')} (desde {fmtHora(c.desde)})</dd>
          <dt>Último sinal</dt>
          <dd>{haQuanto(c.atualizado, agora)}</dd>
          {s && (
            <>
              <dt>Barco</dt>
              <dd>{s.projeto}</dd>
              <dt>Pasta</dt>
              <dd style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>{s.cwd || 'desconhecida'}</dd>
              <dt>Hoje</dt>
              <dd>{fmtTokens(s.tokensHoje)} tokens, {fmtUSD(s.custoHoje)}</dd>
              <dt>Fonte</dt>
              <dd>{s.viaHooks ? 'hooks ao vivo' : 'arquivos do ~/.claude'}</dd>
            </>
          )}
        </dl>

        {s && (
          <div className="abas" role="group" aria-label="Ver">
            <button aria-pressed={aba === 'eventos'} onClick={() => setAba('eventos')}>Eventos</button>
            <button aria-pressed={aba === 'terminal'} onClick={() => setAba('terminal')}>Terminal (T)</button>
          </div>
        )}

        {s && aba === 'terminal' ? (
          <Terminal linhas={s.terminal} />
        ) : (
          <>
            {!s && <div className="secao">Últimos eventos</div>}
            {c.eventos.length === 0 ? (
              <div className="vazio">Nenhum evento ainda.</div>
            ) : (
              <ul className="eventos">
                {c.eventos.slice(0, 50).map((e, i) => (
                  <li key={i}>
                    <time>{fmtHora(e.ts)}</time>
                    <Selo estado={e.estado} />
                    <span>{e.acao}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
