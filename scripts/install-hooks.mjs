#!/usr/bin/env node
// Instala (ou remove com --remove) os hooks do Merry Office no settings.json
// de cada conta do Claude Code: ~/.claude e qualquer ~/.claude-* (CLAUDE_CONFIG_DIR).
// Preserva tudo o que já existe lá e faz backup antes de gravar.
//
//   pnpm hooks:install                       todas as contas encontradas
//   pnpm hooks:install --dir D:/outra/.claude   só essa pasta
//   pnpm hooks:uninstall                     remove de todas
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const remover = args.includes('--remove');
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

function pastas() {
  const i = args.indexOf('--dir');
  if (i >= 0 && args[i + 1]) return [resolve(args[i + 1])];
  if (process.env.CLAUDE_HOME) return [resolve(process.env.CLAUDE_HOME)];
  const home = homedir();
  const achadas = readdirSync(home)
    .filter((n) => /^\.claude([-_.].+)?$/i.test(n))
    .map((n) => join(home, n))
    .filter((d) => {
      try {
        return statSync(d).isDirectory() && existsSync(join(d, 'projects'));
      } catch {
        return false;
      }
    });
  return achadas.length ? achadas : [join(home, '.claude')];
}

function aplicar(dir) {
  const settingsPath = join(dir, 'settings.json');
  let settings = {};
  if (existsSync(settingsPath)) {
    try {
      settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
    } catch {
      console.error(`  ${settingsPath}: JSON inválido, nada foi alterado.`);
      return;
    }
    const backup = `${settingsPath}.merry-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    copyFileSync(settingsPath, backup);
    console.log(`  backup: ${backup}`);
  } else {
    mkdirSync(dir, { recursive: true });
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
      (settings.hooks[ev.nome] ??= []).push({
        ...(ev.matcher ? { matcher: ev.matcher } : {}),
        hooks: [{ type: 'command', command: `node "${hookScript}" ${ev.nome}`, timeout: ev.timeout ?? 5 }],
      });
    }
  }
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  console.log(`  ${remover ? 'removidos de' : 'instalados em'} ${settingsPath}`);
}

console.log(remover ? 'Removendo os hooks do Merry Office:' : 'Instalando os hooks do Merry Office:');
for (const d of pastas()) aplicar(d);
if (!remover) {
  console.log(`Eventos: ${EVENTOS.map((e) => e.nome).join(', ')}`);
  console.log('Sessões do Claude Code já abertas passam a mandar eventos depois de reiniciadas.');
} else {
  console.log('Os outros hooks continuam lá.');
}
