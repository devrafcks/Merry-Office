import { ESTADOS, type Snapshot } from '../../shared/types.ts';
import { haQuanto } from '../../shared/time.ts';
import type { Crew } from '../data/crew.ts';
import { fmtTokens, fmtUSD, Selo } from './format.tsx';

interface Props {
  snap: Snapshot;
  crew: Crew[];
  precisam: Crew[];
  agora: number;
  onClose: () => void;
  onIr: (key: string) => void;
}

export function Summary({ snap, crew, precisam, agora, onClose, onIr }: Props) {
  const s = snap.stats;
  const modelos = Object.entries(s.porModelo).sort((a, b) => b[1].custo - a[1].custo);
  const data = new Date(`${s.data}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="fundo-modal" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Resumo do dia" onClick={(e) => e.stopPropagation()}>
        <h2>
          Diário de bordo
          <button className="fechar" onClick={onClose} aria-label="Fechar resumo">×</button>
        </h2>
        <p className="sub">Resumo de {data}, horário de São Paulo</p>

        <div className="cartoes">
          <div className="cartao"><span>Tokens</span><b>{fmtTokens(s.total)}</b></div>
          <div className="cartao"><span>Custo estimado</span><b>{fmtUSD(s.custo)}</b></div>
          <div className="cartao"><span>Tarefas concluídas</span><b>{s.tarefasConcluidas}</b></div>
          <div className="cartao"><span>Sessões hoje</span><b>{s.sessoesHoje}</b></div>
        </div>

        <div className="secao">Quem precisa de você</div>
        {precisam.length === 0 ? (
          <div className="vazio">Ninguém. Mar calmo por enquanto.</div>
        ) : (
          <ul className="lista-precisa">
            {precisam.map((c) => (
              <li key={c.key}>
                <button onClick={() => onIr(c.key)}>
                  <Selo estado={c.estado} />
                  <span style={{ flex: 1 }}>{c.nome}: {c.acao}</span>
                  <span style={{ opacity: 0.6 }}>{haQuanto(c.desde, agora)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="secao">Tripulação agora</div>
        <div className="estados">
          {ESTADOS.map((e) => {
            const n = crew.filter((c) => c.estado === e).length;
            return n ? (
              <span key={e} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontWeight: 800 }}>
                <Selo estado={e} /> {n}
              </span>
            ) : null;
          })}
        </div>

        <div className="secao">Tokens do Claude Code</div>
        <table className="tabela">
          <tbody>
            <tr><td>Entrada</td><td className="num">{fmtTokens(s.input)}</td></tr>
            <tr><td>Saída</td><td className="num">{fmtTokens(s.output)}</td></tr>
            <tr><td>Cache (escrita)</td><td className="num">{fmtTokens(s.cacheWrite)}</td></tr>
            <tr><td>Cache (leitura)</td><td className="num">{fmtTokens(s.cacheRead)}</td></tr>
          </tbody>
        </table>

        {modelos.length > 0 && (
          <>
            <div className="secao">Por modelo</div>
            <table className="tabela">
              <thead>
                <tr><th>Modelo</th><th className="num">Tokens</th><th className="num">Custo</th></tr>
              </thead>
              <tbody>
                {modelos.map(([m, v]) => (
                  <tr key={m}><td>{m}</td><td className="num">{fmtTokens(v.tokens)}</td><td className="num">{fmtUSD(v.custo)}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <p className="nota">
          O custo é uma estimativa pelo preço público da API. Quem usa o Claude Code com assinatura não paga por token.
        </p>
      </div>
    </div>
  );
}
