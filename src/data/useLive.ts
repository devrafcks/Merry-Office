import { useCallback, useEffect, useRef, useState } from 'react';
import type { Snapshot } from '../../shared/types.ts';
import { createMock } from './mock.ts';

export type Conexao = 'conectando' | 'online' | 'offline' | 'demo';

export function useLive(mock: boolean) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [conexao, setConexao] = useState<Conexao>(mock ? 'demo' : 'conectando');
  const mockRef = useRef<ReturnType<typeof createMock> | null>(null);

  useEffect(() => {
    if (mock) {
      const m = createMock();
      mockRef.current = m;
      setSnap(m.snapshot());
      const t = setInterval(() => {
        m.passo();
        setSnap(m.snapshot());
      }, 1200);
      return () => clearInterval(t);
    }

    const cliente = crypto.randomUUID();
    const visivel = () => (document.visibilityState === 'visible' ? '1' : '0');
    const es = new EventSource(`/api/stream?cliente=${cliente}&visivel=${visivel()}`);
    es.addEventListener('snapshot', (e) => {
      setSnap(JSON.parse((e as MessageEvent).data));
      setConexao('online');
    });
    es.onopen = () => setConexao('online');
    es.onerror = () => setConexao('offline');

    const avisar = () => {
      fetch('/api/presence', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cliente, visivel: visivel() === '1' }),
      }).catch(() => {});
    };
    document.addEventListener('visibilitychange', avisar);
    window.addEventListener('focus', avisar);
    return () => {
      es.close();
      document.removeEventListener('visibilitychange', avisar);
      window.removeEventListener('focus', avisar);
    };
  }, [mock]);

  const decidir = useCallback(
    async (id: string, decisao: 'allow' | 'deny'): Promise<string | null> => {
      if (mock) {
        mockRef.current?.decidir(id, decisao);
        if (mockRef.current) setSnap(mockRef.current.snapshot());
        return null;
      }
      try {
        const res = await fetch(`/api/permission/${encodeURIComponent(id)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ decisao }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          return body.erro || 'não deu para responder esse pedido';
        }
        return null;
      } catch {
        return 'o servidor do Merry Office não respondeu';
      }
    },
    [mock],
  );

  const remover = useCallback(
    async (id: string): Promise<string | null> => {
      if (mock) {
        mockRef.current?.remover(id);
        if (mockRef.current) setSnap(mockRef.current.snapshot());
        return null;
      }
      try {
        const res = await fetch(`/api/bots/${encodeURIComponent(id)}/remover`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        });
        const body = await res.json().catch(() => ({}));
        return res.ok ? null : body.erro || 'não deu para remover';
      } catch {
        return 'o servidor do Merry Office não respondeu';
      }
    },
    [mock],
  );

  return { snap, conexao, decidir, remover };
}
