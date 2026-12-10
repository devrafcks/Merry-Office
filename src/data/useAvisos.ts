import { useCallback, useEffect, useRef, useState } from 'react';
import type { Estado } from '../../shared/types.ts';
import type { Crew } from './crew.ts';

const CHAVE = 'merry.avisos';
const CHAMA: Estado[] = ['esperando_voce', 'erro'];

/** Dois toques curtos, como um caracol-telefone. */
function tocar() {
  try {
    const ctx = new AudioContext();
    const agora = ctx.currentTime;
    [880, 660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = agora + i * 0.16;
      vol.gain.setValueAtTime(0, t);
      vol.gain.linearRampToValueAtTime(0.12, t + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(vol).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* navegador sem áudio */
  }
}

/**
 * Título da aba com quantos esperam você, e (se ligado) som e notificação do
 * sistema quando alguém passa a esperar você ou dá erro.
 */
export function useAvisos(crew: Crew[], pronto: boolean) {
  const [ligado, setLigado] = useState(() => localStorage.getItem(CHAVE) === '1');
  const anterior = useRef<Map<string, Estado> | null>(null);

  const esperando = crew.filter((c) => c.estado === 'esperando_voce').length;
  useEffect(() => {
    document.title = esperando > 0 ? `(${esperando}) Merry Office` : 'Merry Office';
  }, [esperando]);

  useEffect(() => {
    if (!pronto) return;
    const atual = new Map(crew.map((c) => [c.key, c.estado]));
    const antes = anterior.current;
    anterior.current = atual;
    if (!antes || !ligado) return; // primeira leitura não dispara nada
    const novos = crew.filter((c) => CHAMA.includes(c.estado) && antes.has(c.key) && antes.get(c.key) !== c.estado);
    if (novos.length === 0) return;
    tocar();
    if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
      for (const c of novos.slice(0, 3)) {
        const n = new Notification(c.estado === 'erro' ? `${c.nome}: deu erro` : `${c.nome} precisa de você`, {
          body: c.acao,
          tag: c.key,
          icon: '/favicon.svg',
        });
        n.onclick = () => window.focus();
      }
    }
  }, [crew, pronto, ligado]);

  const alternar = useCallback(async () => {
    const novo = !ligado;
    if (novo && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => 'denied');
    }
    localStorage.setItem(CHAVE, novo ? '1' : '0');
    setLigado(novo);
    if (novo) tocar();
  }, [ligado]);

  return { avisosLigados: ligado, alternarAvisos: alternar };
}
