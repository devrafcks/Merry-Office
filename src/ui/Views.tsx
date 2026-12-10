import { useMemo, useState } from 'react';
import type { Lugar } from '../../agents.config.ts';
import { ESTADO_LABEL, type Estado } from '../../shared/types.ts';
import { haQuanto } from '../../shared/time.ts';
import { corDoProjeto, type Crew } from '../data/crew.ts';
import { acaoLegivel, fmtDuracao, iniciais, Selo } from './format.tsx';

export type Visao = 'navio' | 'quadro' | 'lista';
export type Filtro = 'todos' | 'bando' | 'claude';

const ORDEM: Estado[] = ['esperando_voce', 'erro', 'trabalhando', 'pensando', 'terminou', 'ocioso'];

const LUGAR: Record<Lugar, string> = {
  figura_proa: 'Figura de proa',
  pomar: 'Pomar',
  cabine: 'Cabine',
  cozinha: 'Cozinha',
  leitura: 'Leitura',
  bancada: 'Bancada',
  porao: 'Porão',
  enfermaria: 'Enfermaria',
  gavea: 'Gávea',
  vigia: 'Proa',
  reuniao: 'Reunião',
  conves: 'Convés',
};

export function ondeFica(c: Crew): string {
  if (c.sessao) return c.sessao.conta && c.sessao.conta !== 'principal' ? `Barco ${c.sessao.projeto} · ${c.sessao.conta}` : `Barco ${c.sessao.projeto}`;
  return c.cfg ? LUGAR[c.cfg.lugar] ?? 'Convés' : 'Convés';
}

const corDe = (c: Crew) => c.cfg?.cor ?? (c.sessao ? corDoProjeto(c.sessao.projeto) : '#8a5a32');

export function filtrar(crew: Crew[], filtro: Filtro, busca: string): Crew[] {
  const q = busca.trim().toLowerCase();
  return crew.filter((c) => {
    if (filtro === 'bando' && c.tipo !== 'bot') return false;
    if (filtro === 'claude' && c.tipo !== 'sessao') return false;
    if (!q) return true;
    return [c.nome, c.funcao, c.acao, c.tarefa ?? '', ondeFica(c)].some((t) => t.toLowerCase().includes(q));
  });
}

// ---------- barra de filtros ----------

export function Filtros({ filtro, setFiltro, busca, setBusca, total }: { filtro: Filtro; setFiltro: (f: Filtro) => void; busca: string; setBusca: (b: string) => void; total: number }) {
  const opcoes: [Filtro, string][] = [
    ['todos', 'Todos'],
    ['bando', 'Bando'],
    ['claude', 'Claude Code'],
  ];
  return (
    <div className="filtros">
      <div className="chips" role="radiogroup" aria-label="Mostrar">
        {opcoes.map(([v, rotulo]) => (
          <button key={v} role="radio" aria-checked={filtro === v} onClick={() => setFiltro(v)}>
            {rotulo}
          </button>
        ))}
      </div>
      <label className="busca">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, barco ou ação" aria-label="Buscar" />
      </label>
      <span className="contagem">{total} {total === 1 ? 'tripulante' : 'tripulantes'}</span>
    </div>
  );
}

// ---------- quadro ----------

function Cartao({ c, agora, selecionado, onIr }: { c: Crew; agora: number; selecionado: boolean; onIr: (k: string) => void }) {
  const pendente = c.sessao?.pendente;
  return (
    <button className={`cartao-tripulante ${selecionado ? 'selecionado' : ''}`} onClick={() => onIr(c.key)} style={{ ['--cor' as string]: corDe(c) }}>
      <div className="ct-topo">
        <span className="ct-avatar">{iniciais(c.nome)}</span>
        <span className="ct-nome">
          <b>{c.nome}</b>
          <small>{ondeFica(c)}</small>
        </span>
      </div>
      <p className="ct-acao">{acaoLegivel(c.acao, c.estado)}</p>
      {pendente && <span className="ct-pedido">Pedido de permissão: {pendente.tool}</span>}
      <div className="ct-rodape">
        <span>{c.tipo === 'bot' ? 'Bando' : 'Claude Code'}</span>
        <time>{fmtDuracao(c.desde, agora)}</time>
      </div>
    </button>
  );
}

export function Quadro({ crew, agora, sel, onIr }: { crew: Crew[]; agora: number; sel: string | null; onIr: (k: string) => void }) {
  return (
    <div className="quadro">
      {ORDEM.map((estado) => {
        const lista = crew.filter((c) => c.estado === estado).sort((a, b) => a.desde.localeCompare(b.desde));
        return (
          <section key={estado} className="coluna" style={{ ['--estado' as string]: `var(--${estado})` }}>
            <h3>
              <span>{ESTADO_LABEL[estado]}</span>
              <b>{lista.length}</b>
            </h3>
            <div className="coluna-itens">
              {lista.length === 0 ? <p className="coluna-vazia">ninguém</p> : lista.map((c) => <Cartao key={c.key} c={c} agora={agora} selecionado={c.key === sel} onIr={onIr} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ---------- lista ----------

type Coluna = 'nome' | 'onde' | 'estado' | 'tempo' | 'sinal';

export function Lista({ crew, agora, sel, onIr }: { crew: Crew[]; agora: number; sel: string | null; onIr: (k: string) => void }) {
  const [ordem, setOrdem] = useState<{ col: Coluna; asc: boolean }>({ col: 'estado', asc: true });

  const linhas = useMemo(() => {
    const valor = (c: Crew): string | number => {
      switch (ordem.col) {
        case 'nome':
          return c.nome.toLowerCase();
        case 'onde':
          return ondeFica(c).toLowerCase();
        case 'estado':
          return ORDEM.indexOf(c.estado) * 1e13 + new Date(c.desde).getTime();
        case 'tempo':
          return -new Date(c.desde).getTime();
        case 'sinal':
          return -new Date(c.atualizado).getTime();
      }
    };
    return [...crew].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const r = va < vb ? -1 : va > vb ? 1 : 0;
      return ordem.asc ? r : -r;
    });
  }, [crew, ordem]);

  const Cab = ({ col, children }: { col: Coluna; children: string }) => (
    <th aria-sort={ordem.col === col ? (ordem.asc ? 'ascending' : 'descending') : 'none'}>
      <button onClick={() => setOrdem((o) => ({ col, asc: o.col === col ? !o.asc : true }))}>
        {children}
        <svg viewBox="0 0 12 12" aria-hidden="true" className={ordem.col === col ? (ordem.asc ? 'sobe' : 'desce') : ''}>
          <path d="M3 5l3-3 3 3M3 7l3 3 3-3" />
        </svg>
      </button>
    </th>
  );

  return (
    <div className="lista-wrap">
      <table className="lista">
        <thead>
          <tr>
            <Cab col="nome">Tripulante</Cab>
            <Cab col="onde">Onde</Cab>
            <Cab col="estado">Estado</Cab>
            <th className="sem-ordem">Ação</th>
            <Cab col="tempo">Nesse estado</Cab>
            <Cab col="sinal">Último sinal</Cab>
          </tr>
        </thead>
        <tbody>
          {linhas.map((c) => (
            <tr key={c.key} className={c.key === sel ? 'selecionado' : ''} onClick={() => onIr(c.key)}>
              <td>
                <button className="lista-nome" onClick={() => onIr(c.key)} style={{ ['--cor' as string]: corDe(c) }}>
                  <span className="ct-avatar">{iniciais(c.nome)}</span>
                  <span>
                    <b>{c.nome}</b>
                    <small>{c.funcao}</small>
                  </span>
                </button>
              </td>
              <td>{ondeFica(c)}</td>
              <td>
                <Selo estado={c.estado} />
              </td>
              <td className="lista-acao">
                {acaoLegivel(c.acao, c.estado)}
                {c.sessao?.pendente && <span className="ct-pedido">pedido: {c.sessao.pendente.tool}</span>}
              </td>
              <td className="num">{fmtDuracao(c.desde, agora)}</td>
              <td className="num">{haQuanto(c.atualizado, agora)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {linhas.length === 0 && <p className="vazio">Ninguém com esse filtro.</p>}
    </div>
  );
}
