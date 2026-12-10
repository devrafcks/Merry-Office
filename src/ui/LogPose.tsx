import { useEffect, useRef } from 'react';
import type { Crew } from '../data/crew.ts';

interface Props {
  alvo: Crew | null;
  total: number;
  posicao: (key: string) => { x: number; y: number } | null;
  onClick: () => void;
}

/** Bússola que aponta para quem precisa de você. */
export function LogPose({ alvo, total, posicao, onClick }: Props) {
  const bussola = useRef<HTMLDivElement>(null);
  const agulha = useRef<HTMLDivElement>(null);
  const alvoRef = useRef(alvo);
  alvoRef.current = alvo;

  useEffect(() => {
    let raf = 0;
    let angulo = 0;
    const loop = (ms: number) => {
      const el = bussola.current;
      const ag = agulha.current;
      if (el && ag) {
        let desejado: number;
        const a = alvoRef.current;
        const p = a ? posicao(a.key) : null;
        if (p) {
          const r = el.getBoundingClientRect();
          desejado = (Math.atan2(p.y - (r.top + r.height / 2), p.x - (r.left + r.width / 2)) * 180) / Math.PI + 90;
        } else {
          desejado = Math.sin(ms / 900) * 25; // sem alvo, a agulha fica dançando
        }
        const d = ((desejado - angulo + 540) % 360) - 180;
        angulo += d * 0.12;
        ag.style.transform = `rotate(${angulo}deg)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [posicao]);

  const detalhe = alvo
    ? total > 1
      ? `e mais ${total - 1} na fila`
      : alvo.estado === 'erro'
        ? 'deu erro'
        : 'precisa de você'
    : 'ninguém te chamando';

  return (
    <button className={`logpose ${alvo ? 'urgente' : ''}`} onClick={onClick} title="Log Pose: aponta para quem precisa de você (tecla P)">
      <div className="bussola" ref={bussola}>
        <div className="agulha" ref={agulha} />
        <div className="centro" />
      </div>
      <div className="rotulo">
        <b>{alvo ? alvo.nome : 'Mar calmo'}</b>
        <span>{detalhe}</span>
      </div>
    </button>
  );
}
