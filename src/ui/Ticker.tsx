import { useMemo } from 'react';
import { ESTADO_LABEL } from '../../shared/types.ts';
import type { Crew } from '../data/crew.ts';
import { acaoLegivel, fmtDiaHora } from './format.tsx';

interface Props {
  crew: Crew[];
  onIr: (key: string) => void;
}

const SEIS_HORAS = 6 * 3600_000;

/** Faixa de notícias do bando: os últimos eventos de todo mundo, rolando. */
export function Ticker({ crew, onIr }: Props) {
  const itens = useMemo(() => {
    const limite = Date.now() - SEIS_HORAS;
    return crew
      .flatMap((c) => c.eventos.slice(0, 6).map((e) => ({ key: c.key, nome: c.nome, ...e })))
      .filter((e) => new Date(e.ts).getTime() > limite)
      .sort((a, b) => b.ts.localeCompare(a.ts))
      .slice(0, 24);
  }, [crew]);

  if (itens.length === 0) return null;

  // ~4 s por notícia, para dar tempo de ler
  const duracao = Math.max(40, itens.length * 4);
  const lista = (copia: boolean) =>
    itens.map((e, i) => (
      <button
        key={`${copia ? 'b' : 'a'}${i}`}
        className="noticia"
        onClick={() => onIr(e.key)}
        tabIndex={copia ? -1 : 0}
        aria-hidden={copia || undefined}
        style={{ ['--ev' as string]: `var(--${e.estado})` }}
        title={`${e.nome}: ${ESTADO_LABEL[e.estado]}`}
      >
        <time>{fmtDiaHora(e.ts)}</time>
        <b>{e.nome}</b>
        <span>{acaoLegivel(e.acao, e.estado)}</span>
        <svg className="estrela" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5l2.6 6.4 6.9.5-5.3 4.4 1.7 6.7L12 16.8l-5.9 3.7 1.7-6.7-5.3-4.4 6.9-.5z" />
        </svg>
      </button>
    ));

  return (
    <div className="ticker" role="region" aria-label="Jornal do bando: últimos eventos">
      <div className="ticker-selo">Jornal do bando</div>
      <div className="ticker-trilho">
        <div className="ticker-faixa" style={{ animationDuration: `${duracao}s` }}>
          {lista(false)}
          {lista(true)}
        </div>
      </div>
    </div>
  );
}
