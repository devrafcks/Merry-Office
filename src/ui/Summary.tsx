import { ESTADOS, type Snapshot } from '../../shared/types.ts';
import { haQuanto } from '../../shared/time.ts';
import type { Crew } from '../data/crew.ts';
import { acaoLegivel, Selo } from './format.tsx';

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
  const data = new Date(`${s.data}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const sessoes = crew.filter((c) => c.tipo === 'sessao');
  const bots = crew.filter((c) => c.tipo === 'bot');
  const ativos = (lista: Crew[]) => lista.filter((c) => c.estado !== 'ocioso').length;
  const barcos = new Map<string, Crew[]>();
  for (const c of sessoes) {
    const nome = c.sessao!.conta && c.sessao!.conta !== 'principal' ? `${c.sessao!.projeto} · ${c.sessao!.conta}` : c.sessao!.projeto;
    barcos.set(nome, [...(barcos.get(nome) ?? []), c]);
  }

  return (
    <div className="fundo-modal" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Resumo do dia" onClick={(e) => e.stopPropagation()}>
        <h2>
          Diário de bordo
          <button className="fechar" onClick={onClose} aria-label="Fechar resumo (Esc)">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </h2>
        <p className="sub">{data}, horário de São Paulo</p>

        <p className="manchete">
          Hoje o bando fechou <b className="adesivo laranja">{s.tarefasConcluidas}</b> {s.tarefasConcluidas === 1 ? 'tarefa' : 'tarefas'}, com{' '}
          <b className="adesivo azul">{s.sessoesHoje}</b> {s.sessoesHoje === 1 ? 'sessão' : 'sessões'} do Claude e{' '}
          <b className="adesivo creme">
            {ativos(bots)} de {bots.length}
          </b>{' '}
          bots acordados.
        </p>

        <div className="secao">Quem precisa de você</div>
        {precisam.length === 0 ? (
          <div className="vazio">Ninguém. Mar calmo por enquanto.</div>
        ) : (
          <ul className="lista-precisa">
            {precisam.map((c) => (
              <li key={c.key}>
                <button onClick={() => onIr(c.key)}>
                  <Selo estado={c.estado} />
                  <span style={{ flex: 1 }}>{c.nome}: {acaoLegivel(c.acao, c.estado)}</span>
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
              <span key={e} className="estado-n">
                <Selo estado={e} /> {n}
              </span>
            ) : null;
          })}
        </div>

        <div className="secao">Conexões</div>
        <ul className="conexoes">
          <li className={snap.hooks.instalados ? 'ok' : 'meio'}>
            <i />
            Claude Code: {snap.hooks.instalados ? 'ao vivo pelos hooks' : 'só pelos arquivos (rode pnpm hooks:install)'}
            {snap.contas.length > 1 && <span> · contas: {snap.contas.join(', ')}</span>}
          </li>
          <li className={!snap.bando.configurado ? 'meio' : snap.bando.online ? 'ok' : 'ruim'}>
            <i />
            Bando (Grok Bot): {!snap.bando.configurado ? 'Worker não configurado' : snap.bando.online ? 'conectado' : snap.bando.erro || 'offline'}
          </li>
        </ul>

        <div className="secao">Barcos do Claude Code</div>
        {barcos.size === 0 ? (
          <div className="vazio">Nenhuma sessão aberta agora.</div>
        ) : (
          <ul className="lista-precisa">
            {[...barcos.entries()].map(([nome, lista]) => (
              <li key={nome}>
                <button onClick={() => onIr(lista.find((c) => c.estado !== 'ocioso')?.key ?? lista[0].key)}>
                  <b style={{ flex: 1 }}>{nome}</b>
                  <span style={{ opacity: 0.7 }}>
                    {lista.length} {lista.length === 1 ? 'sessão' : 'sessões'}, {ativos(lista)} {ativos(lista) === 1 ? 'ativa' : 'ativas'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
