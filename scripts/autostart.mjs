#!/usr/bin/env node
// Deixa o Merry Office ligado sempre que você entrar no Windows.
//   pnpm autostart:install   cria a tarefa "Merry Office" e já liga agora
//   pnpm autostart:remove    apaga a tarefa e desliga
//   pnpm autostart:status    mostra se está rodando
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TAREFA = 'Merry Office';
const acao = process.argv[2] || 'install';
const logs = join(root, 'logs');
const vbs = join(logs, 'iniciar-merry.vbs');
const pidFile = join(logs, 'supervisor.pid');

if (process.platform !== 'win32') {
  console.log('Este atalho é para Windows. No Linux ou macOS, rode "pnpm sempre" num serviço (systemd, launchd ou pm2) ou use "pnpm up" com Docker.');
  process.exit(0);
}

const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });

function pararSupervisor() {
  if (!existsSync(pidFile)) return;
  const pid = readFileSync(pidFile, 'utf8').trim();
  if (pid) run('taskkill', ['/PID', pid, '/T', '/F']);
  try {
    unlinkSync(pidFile);
  } catch {
    /* ignora */
  }
}

async function online() {
  try {
    const r = await fetch('http://127.0.0.1:4848/api/health', { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

if (acao === 'install') {
  if (await online()) {
    console.log('Já tem um Merry Office respondendo na porta 4848 (talvez o "pnpm dev"). Feche ele antes, para a tarefa conseguir usar a porta.');
    process.exit(1);
  }
  mkdirSync(logs, { recursive: true });
  // o .vbs abre o supervisor sem janela de terminal
  const cmd = `"${process.execPath}" "${join(root, 'scripts', 'supervisor.mjs')}"`;
  writeFileSync(vbs, `Set sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = "${root}"\r\nsh.Run "${cmd.replace(/"/g, '""')}", 0, False\r\n`);
  const r = run('schtasks', ['/Create', '/SC', 'ONLOGON', '/TN', TAREFA, '/TR', `wscript.exe "${vbs}"`, '/RL', 'LIMITED', '/F']);
  if (r.status !== 0) {
    console.error('Não consegui criar a tarefa:', r.stderr || r.stdout);
    process.exit(1);
  }
  run('schtasks', ['/Run', '/TN', TAREFA]);
  process.stdout.write('Tarefa "Merry Office" criada. Ligando');
  for (let i = 0; i < 40 && !(await online()); i++) {
    await new Promise((ok) => setTimeout(ok, 1500));
    process.stdout.write('.');
  }
  console.log((await online()) ? '\nNo ar em http://localhost:4848 e vai ligar sozinho quando você entrar no Windows.' : `\nAinda não respondeu. Veja o log em ${join(logs, 'merry.log')}`);
} else if (acao === 'remove') {
  run('schtasks', ['/Delete', '/TN', TAREFA, '/F']);
  pararSupervisor();
  console.log('Tarefa removida e Merry Office desligado.');
} else {
  const q = run('schtasks', ['/Query', '/TN', TAREFA]);
  console.log(q.status === 0 ? 'Tarefa "Merry Office": instalada' : 'Tarefa "Merry Office": não instalada');
  console.log((await online()) ? 'Servidor: no ar em http://localhost:4848' : 'Servidor: desligado');
}
