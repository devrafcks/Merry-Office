#!/usr/bin/env node
// Mantém o Merry Office no ar: gera o build se precisar, sobe o servidor em
// modo produção e reinicia sozinho se ele cair. Log em logs/merry.log.
// Uso direto: pnpm sempre   (ou via tarefa do Windows: pnpm autostart:install)
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const logs = join(root, 'logs');
const logFile = join(logs, 'merry.log');
mkdirSync(logs, { recursive: true });
writeFileSync(join(logs, 'supervisor.pid'), String(process.pid));

function log(msg) {
  try {
    if (existsSync(logFile) && statSync(logFile).size > 5 * 1024 * 1024) renameSync(logFile, `${logFile}.1`);
  } catch {
    /* ignora */
  }
  appendFileSync(logFile, `[${new Date().toISOString()}] ${msg}\n`);
}

/** Data de modificação mais nova dentro de uma pasta. */
function maisNovo(dir) {
  let t = 0;
  for (const it of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, it.name);
    t = Math.max(t, it.isDirectory() ? maisNovo(p) : statSync(p).mtimeMs);
  }
  return t;
}

function garantirBuild() {
  const index = join(root, 'dist', 'index.html');
  const fontes = Math.max(maisNovo(join(root, 'src')), statSync(join(root, 'agents.config.ts')).mtimeMs, statSync(join(root, 'index.html')).mtimeMs);
  if (existsSync(index) && statSync(index).mtimeMs >= fontes) return;
  log('gerando o build do front...');
  const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const r = spawnSync(process.execPath, [vite, 'build'], { cwd: root, encoding: 'utf8' });
  log(r.status === 0 ? 'build pronto' : `build falhou:\n${r.stdout}\n${r.stderr}`);
}

let tentativas = 0;
let filho = null;

function subir() {
  garantirBuild();
  const tsx = join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const inicio = Date.now();
  filho = spawn(process.execPath, [tsx, 'server/index.ts'], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  log(`servidor iniciado (pid ${filho.pid})`);
  filho.stdout.on('data', (d) => log(String(d).trimEnd()));
  filho.stderr.on('data', (d) => log(String(d).trimEnd()));
  filho.on('exit', (code) => {
    filho = null;
    // ficou no ar mais de 1 min: zera a contagem de falhas
    if (Date.now() - inicio > 60_000) tentativas = 0;
    tentativas++;
    const espera = code === 3 ? 30_000 : Math.min(30_000, 1000 * 2 ** Math.min(tentativas, 5));
    log(`servidor saiu (código ${code}); tentando de novo em ${Math.round(espera / 1000)} s`);
    setTimeout(subir, espera);
  });
}

function encerrar() {
  log('supervisor encerrado');
  filho?.kill();
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);

log('supervisor iniciado');
subir();
