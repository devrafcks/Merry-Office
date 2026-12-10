#!/usr/bin/env node
// Instala (ou remove com --remove) os hooks do Merry Office em ~/.claude/settings.json.
// Preserva tudo o que já existe lá e faz backup antes de gravar.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const remover = process.argv.includes('--remove');
const claudeHome = process.env.CLAUDE_HOME || join(homedir(), '.claude');
const settingsPath = join(claudeHome, 'settings.json');
const here = dirname(fileURLToPath(import.meta.url));
const hookScript = resolve(here, '..', 'hooks', 'merry-hook.mjs').replace(/\\/g, '/');
const MARCA = 'merry-hook.mjs';

const EVENTOS = [
  { nome: 'SessionStart' },
  { nome: 'SessionEnd' },
  { nome: 'UserPromptSubmit' },
  { nome: 'PreToolUse', matcher: '*' },
  { nome: 'PostToolUse', matcher: '*' },
  { nome: 'PostToolUseFailure', matcher: '*' },
  { nome: 'PermissionRequest', matcher: '*', timeout: 130 },
  { nome: 'Notification' },
  { nome: 'PreCompact' },
  { nome: 'Stop' },
  { nome: 'SubagentStop' },
];

let settings = {};
if (existsSync(settingsPath)) {
  const raw = readFileSync(settingsPath, 'utf8');
  try {
    settings = JSON.parse(raw);
  } catch (e) {
    console.error(`Não consegui ler ${settingsPath} (JSON inválido). Nada foi alterado.`);
    process.exit(1);
  }
  const backup = `${settingsPath}.merry-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  copyFileSync(settingsPath, backup);
  console.log(`Backup salvo em ${backup}`);
} else {
  mkdirSync(dirname(settingsPath), { recursive: true });
}

settings.hooks ??= {};

// remove entradas antigas do Merry Office (deixa as outras intactas)
for (const [evento, grupos] of Object.entries(settings.hooks)) {
  if (!Array.isArray(grupos)) continue;
  const limpos = grupos
    .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || '').includes(MARCA)) }))
    .filter((g) => g.hooks.length > 0);
  if (limpos.length) settings.hooks[evento] = limpos;
  else delete settings.hooks[evento];
}

if (!remover) {
  for (const ev of EVENTOS) {
    const grupo = {
      ...(ev.matcher ? { matcher: ev.matcher } : {}),
      hooks: [{ type: 'command', command: `node "${hookScript}" ${ev.nome}`, timeout: ev.timeout ?? 5 }],
    };
    (settings.hooks[ev.nome] ??= []).push(grupo);
  }
}

if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');

if (remover) {
  console.log('Hooks do Merry Office removidos. Os outros hooks continuam lá.');
} else {
  console.log(`Hooks do Merry Office instalados em ${settingsPath}`);
  console.log(`Eventos: ${EVENTOS.map((e) => e.nome).join(', ')}`);
  console.log('Sessões do Claude Code já abertas passam a mandar eventos depois de reiniciadas.');
}
