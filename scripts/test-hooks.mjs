#!/usr/bin/env node
// Simula uma sessão do Claude Code mandando eventos pelo hook real,
// para conferir o escritório sem precisar instalar nada.
// Uso: pnpm hooks:test   (com o pnpm dev rodando)
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hook = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'merry-hook.mjs');
const session_id = 'teste-' + Math.random().toString(16).slice(2, 8);
const cwd = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'barco-de-teste');

function enviar(payload) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, [hook, payload.hook_event_name], { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('close', () => ok(out));
    p.stdin.end(JSON.stringify({ session_id, cwd, transcript_path: '', ...payload }));
  });
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const passos = [
  { hook_event_name: 'SessionStart', source: 'startup' },
  { hook_event_name: 'UserPromptSubmit', prompt: 'roda os testes do projeto' },
  { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: '/x/src/App.tsx' } },
  { hook_event_name: 'PostToolUse', tool_name: 'Read' },
  { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'pnpm test' } },
  { hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: '2 testes falharam' },
  { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: '/x/src/soma.ts' } },
  { hook_event_name: 'PostToolUse', tool_name: 'Edit' },
];

console.log(`Sessão de teste ${session_id} no barco "barco-de-teste"`);
for (const p of passos) {
  console.log(' ->', p.hook_event_name, p.tool_name || '');
  await enviar(p);
  await esperar(1800);
}
console.log(' -> PermissionRequest (abra o Merry Office e aprove ou negue no painel; espera até 90 s)');
const out = await enviar({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'git push origin main' } });
console.log('    resposta do hook:', out || '(nenhuma: o Claude Code perguntaria no terminal)');
await enviar({ hook_event_name: 'Stop' });
console.log(' -> Stop (comemora com caneca e a gaivota traz o jornal)');
await esperar(8000);
await enviar({ hook_event_name: 'SessionEnd', reason: 'teste' });
console.log(' -> SessionEnd (o barco some em 1 minuto)');
