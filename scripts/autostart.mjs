#!/usr/bin/env node
// Deixa o Merry Office ligado sempre que você entrar no Windows, sem precisar
// de administrador: coloca um atalho (.vbs) na pasta de Inicialização do usuário.
//   pnpm autostart:install   instala e já liga agora
//   pnpm autostart:remove    tira da inicialização e desliga
//   pnpm autostart:status    mostra se está instalado e rodando
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const acao = process.argv[2] || 'install';
const logs = join(root, 'logs');
const pidFile = join(logs, 'supervisor.pid');

if (process.platform !== 'win32') {
  console.log('Este atalho é para Windows. No Linux ou macOS, rode "pnpm sempre" num serviço (systemd, launchd ou pm2) ou use "pnpm up" com Docker.');
  process.exit(0);
}

const appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
const pastaInicializacao = join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
const atalho = join(pastaInicializacao, 'Merry Office.vbs');

const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });

async function online() {
  try {
    const r = await fetch('http://127.0.0.1:4848/api/health', { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

function pararSupervisor() {
  if (!existsSync(pidFile)) return false;
  const pid = readFileSync(pidFile, 'utf8').trim();
  if (pid) run('taskkill', ['/PID', pid, '/T', '/F']);
  try {
    unlinkSync(pidFile);
  } catch {
    /* ignora */
  }
  return true;
}

if (acao === 'install') {
  pararSupervisor(); // reinstalar troca o que estiver rodando
  await new Promise((ok) => setTimeout(ok, 800));
  if (await online()) {
    console.log('Já tem um Merry Office respondendo na porta 4848 (talvez o "pnpm dev"). Feche ele antes e rode de novo.');
    process.exit(1);
  }
  mkdirSync(logs, { recursive: true });
  mkdirSync(pastaInicializacao, { recursive: true });
  // o .vbs abre o supervisor sem janela de terminal
  const cmd = `"${process.execPath}" "${join(root, 'scripts', 'supervisor.mjs')}"`;
  writeFileSync(atalho, `Set sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = "${root}"\r\nsh.Run "${cmd.replace(/"/g, '""')}", 0, False\r\n`);
  // tarefa antiga, se existir, sai (agora usamos só a pasta de Inicialização)
  run('schtasks', ['/Delete', '/TN', 'Merry Office', '/F']);
  spawn('wscript.exe', [atalho], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  process.stdout.write(`Atalho criado em:\n  ${atalho}\nLigando`);
  for (let i = 0; i < 40 && !(await online()); i++) {
    await new Promise((ok) => setTimeout(ok, 1500));
    process.stdout.write('.');
  }
  console.log(
    (await online())
      ? '\nNo ar em http://localhost:4848 e vai ligar sozinho sempre que você entrar no Windows.'
      : `\nAinda não respondeu. Veja o log em ${join(logs, 'merry.log')}`,
  );
} else if (acao === 'remove') {
  if (existsSync(atalho)) unlinkSync(atalho);
  run('schtasks', ['/Delete', '/TN', 'Merry Office', '/F']);
  pararSupervisor();
  console.log('Merry Office tirado da inicialização e desligado.');
} else {
  console.log(existsSync(atalho) ? `Inicialização: instalado (${atalho})` : 'Inicialização: não instalado');
  console.log((await online()) ? 'Servidor: no ar em http://localhost:4848' : 'Servidor: desligado');
}
