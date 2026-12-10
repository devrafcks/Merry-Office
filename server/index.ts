import './env.ts';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { getRequestListener } from '@hono/node-server';
import { Hono, type MiddlewareHandler } from 'hono';
import { streamSSE } from 'hono/streaming';
import { receberStatusLocal, removerBot, startBando } from './bando.ts';
import { decidir, handleHook, pedirPermissao, type HookPayload } from './claude/hooks.ts';
import { startScanner } from './claude/scanner.ts';
import { env } from './env.ts';
import { store } from './store.ts';

// ---------- proteção: só localhost ----------

const HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1', ...env.allowedHosts]);
function hostOk(h: string | undefined | null): boolean {
  if (!h) return false;
  let name = h.toLowerCase();
  try {
    if (name.includes('://')) name = new URL(name).hostname;
    else name = name.replace(/:\d+$/, '');
  } catch {
    return false;
  }
  return HOSTS.has(name) || name.endsWith('.localhost');
}

const guardaHost: MiddlewareHandler = async (c, next) => {
  if (!hostOk(c.req.header('host'))) return c.text('host não permitido', 403);
  const origin = c.req.header('origin');
  if (origin && !hostOk(origin)) return c.text('origem não permitida', 403);
  if (c.req.method === 'POST' && !(c.req.header('content-type') || '').includes('application/json')) {
    return c.text('envie JSON', 415);
  }
  await next();
};

// ---------- API ----------

const app = new Hono();
app.use('/api/*', guardaHost);

app.get('/api/health', (c) => c.json({ ok: true }));
app.get('/api/snapshot', (c) => c.json(store.snapshot()));

app.get('/api/stream', (c) => {
  const clientId = c.req.query('cliente') || randomUUID();
  return streamSSE(c, async (stream) => {
    let aberto = true;
    store.clientes.set(clientId, { visivel: c.req.query('visivel') !== '0' });
    const enviar = () => {
      if (aberto) stream.writeSSE({ event: 'snapshot', data: JSON.stringify(store.snapshot()) }).catch(() => {});
    };
    store.on('change', enviar);
    stream.onAbort(() => {
      aberto = false;
      store.off('change', enviar);
      store.clientes.delete(clientId);
    });
    enviar();
    while (aberto) {
      await stream.sleep(15_000);
      if (aberto) await stream.writeSSE({ event: 'ping', data: String(Date.now()) }).catch(() => {});
    }
  });
});

app.post('/api/presence', async (c) => {
  const { cliente, visivel } = await c.req.json<{ cliente: string; visivel: boolean }>();
  const cl = store.clientes.get(cliente);
  if (cl) cl.visivel = !!visivel;
  return c.json({ ok: true });
});

// status de um bot que roda neste computador (mesmo formato do Worker)
app.post('/api/status', async (c) => {
  if (env.bandoToken) {
    const auth = c.req.header('authorization') || '';
    if (auth !== `Bearer ${env.bandoToken}`) return c.json({ erro: 'token inválido' }, 401);
  }
  const r = receberStatusLocal(await c.req.json().catch(() => null));
  return r.ok ? c.json(r) : c.json(r, 400);
});

// um bot se exclui (mesmo token do Worker): sai do navio e do Worker
app.delete('/api/agents/:id', async (c) => {
  if (env.bandoToken && c.req.header('authorization') !== `Bearer ${env.bandoToken}`) return c.json({ erro: 'token inválido' }, 401);
  const r = await removerBot(c.req.param('id'));
  return c.json(r, r.ok ? 200 : 404);
});

// botão "Remover do navio" do painel lateral
app.post('/api/bots/:id/remover', async (c) => {
  if (!c.req.header('origin')) return c.text('origem obrigatória', 403);
  const r = await removerBot(c.req.param('id'));
  return c.json(r, r.ok ? 200 : 400);
});

// eventos dos hooks do Claude Code
app.post('/api/hooks', async (c) => {
  const p = await c.req.json<HookPayload>().catch(() => null);
  if (p) handleHook(p);
  return c.json({ ok: true });
});

// PermissionRequest: segura até você decidir na tela (ou devolve null)
app.post('/api/hooks/permission', async (c) => {
  const p = await c.req.json<HookPayload>().catch(() => null);
  if (!p) return c.json({ decision: null });
  const decision = await pedirPermissao(p, c.req.raw.signal);
  return c.json({ decision });
});

// botão Aprovar / Negar do painel lateral
app.post('/api/permission/:id', async (c) => {
  if (!c.req.header('origin')) return c.text('origem obrigatória', 403);
  const { decisao } = await c.req.json<{ decisao: 'allow' | 'deny' }>();
  if (decisao !== 'allow' && decisao !== 'deny') return c.text('decisão inválida', 400);
  const ok = decidir(c.req.param('id'), decisao);
  return ok ? c.json({ ok: true }) : c.json({ ok: false, erro: 'pedido já expirou ou foi respondido no terminal' }, 410);
});

const apiListener = getRequestListener(app.fetch);

// ---------- front ----------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

const distDir = resolve('dist');

async function servirEstatico(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost');
  let file = normalize(join(distDir, decodeURIComponent(url.pathname)));
  if (!file.startsWith(distDir) || !existsSync(file) || url.pathname === '/') file = join(distDir, 'index.html');
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('rode "pnpm build" antes de "pnpm start"');
  }
}

let frontHandler: (req: IncomingMessage, res: ServerResponse) => void = servirEstatico;

const server = createServer((req, res) => {
  if (!hostOk(req.headers.host)) {
    res.writeHead(403).end('host não permitido');
    return;
  }
  if ((req.url || '').startsWith('/api/')) apiListener(req, res);
  else frontHandler(req, res);
});

if (!env.prod) {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({
    server: { middlewareMode: true, hmr: { server } },
    appType: 'spa',
  });
  frontHandler = (req, res) => vite.middlewares(req, res);
} else if (!existsSync(join(distDir, 'index.html'))) {
  console.warn('[merry] pasta dist não encontrada: rode "pnpm build"');
}

server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`[merry] a porta ${env.port} já está em uso (outro Merry Office aberto?)`);
    process.exit(3);
  }
  throw e;
});

server.listen(env.port, env.host, () => {
  console.log(`\n  ⛵ Merry Office no ar: http://localhost:${env.port}  (demo: http://localhost:${env.port}/?mock=1)\n`);
  if (!env.bandoUrl) console.log('  [merry] BANDO_STATUS_URL vazio: os bots aparecem sem sinal até o Worker ser configurado');
});

startScanner();
startBando();

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
