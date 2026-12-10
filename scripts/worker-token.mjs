#!/usr/bin/env node
// Gera um BANDO_STATUS_TOKEN aleatório, grava no Worker com "wrangler secret put"
// e no .env local. O valor nunca é impresso na tela.
// Uso: pnpm worker:token            (gera um novo, ou reaproveita o do .env)
//      pnpm worker:token --novo     (força gerar outro)
//      pnpm worker:token --url https://bando-status.SEU.workers.dev
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(root, '.env');
const exemplo = join(root, '.env.example');
const args = process.argv.slice(2);
const forcar = args.includes('--novo');
const urlIdx = args.indexOf('--url');
const url = urlIdx >= 0 ? args[urlIdx + 1] : '';

let conteudo = existsSync(envPath) ? readFileSync(envPath, 'utf8') : readFileSync(exemplo, 'utf8');

function definir(chave, valor) {
  const re = new RegExp(`^${chave}=.*$`, 'm');
  conteudo = re.test(conteudo) ? conteudo.replace(re, `${chave}=${valor}`) : `${conteudo.trimEnd()}\n${chave}=${valor}\n`;
}

const atual = conteudo.match(/^BANDO_STATUS_TOKEN=(.+)$/m)?.[1]?.trim();
const token = !forcar && atual ? atual : randomBytes(32).toString('base64url');

const wrangler = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const r = spawnSync(wrangler, ['exec', 'wrangler', 'secret', 'put', 'BANDO_STATUS_TOKEN'], {
  cwd: join(root, 'worker'),
  input: token,
  stdio: ['pipe', 'inherit', 'inherit'],
  shell: process.platform === 'win32',
});
if (r.status !== 0) {
  console.error('\nNão consegui gravar o segredo no Cloudflare. Rode "pnpm --dir worker exec wrangler login" e tente de novo.');
  process.exit(1);
}

definir('BANDO_STATUS_TOKEN', token);
if (url) definir('BANDO_STATUS_URL', url.replace(/\/+$/, ''));
writeFileSync(envPath, conteudo);
console.log(`\nToken gravado como segredo BANDO_STATUS_TOKEN no Worker e em ${envPath} (o valor não foi exibido).`);
