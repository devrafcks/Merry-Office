import { useEffect, useRef } from 'react';
import type { TerminalLine } from '../../shared/types.ts';
import { fmtHoraSeg } from './format.tsx';

export function Terminal({ linhas }: { linhas: TerminalLine[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const colado = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && colado.current) el.scrollTop = el.scrollHeight;
  }, [linhas]);

  return (
    <div
      className="terminal"
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
      }}
    >
      {linhas.length === 0 && <div className="l sistema">sem atividade registrada ainda</div>}
      {linhas.map((l, i) => (
        <div key={i} className={`l ${l.tipo}`}>
          <time>{fmtHoraSeg(l.ts)}</time>
          {l.texto}
        </div>
      ))}
    </div>
  );
}
