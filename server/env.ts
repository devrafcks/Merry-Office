import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');

const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

export interface ContaClaude {
  /** nome curto da conta (ex.: principal, trabalho) */
  conta: string;
  /** pasta de configuração do Claude Code */
  dir: string;
}

/** Nome da conta a partir da pasta: .claude vira "principal", .claude-trabalho vira "trabalho". */
export function nomeDaConta(dir: string): string {
  const b = basename(dir).replace(/^\./, '');
  const m = b.match(/^claude[-_.](.+)$/i);
  return m ? m[1] : b === 'claude' ? 'principal' : b;
}

/**
 * Contas do Claude Code para acompanhar.
 * CLAUDE_HOMES=principal=C:/Users/voce/.claude,trabalho=D:/outra/.claude
 * Sem a variável, procura automaticamente ~/.claude e ~/.claude-* (cada uma é
 * uma conta, como as usadas com CLAUDE_CONFIG_DIR).
 */
function detectarContas(): ContaClaude[] {
  const lista = process.env.CLAUDE_HOMES || process.env.CLAUDE_HOME || '';
  if (lista.trim()) {
    return lista
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const i = item.indexOf('=');
        // "rotulo=caminho" (cuidado com C:\ no Windows: só vale se o rótulo não tem barra)
        if (i > 0 && !/[\\/:]/.test(item.slice(0, i))) return { conta: item.slice(0, i), dir: resolve(item.slice(i + 1)) };
        return { conta: nomeDaConta(item), dir: resolve(item) };
      });
  }
  const home = homedir();
  const achadas: ContaClaude[] = [];
  try {
    for (const nome of readdirSync(home)) {
      if (!/^\.claude([-_.].+)?$/i.test(nome)) continue;
      const dir = join(home, nome);
      try {
        if (statSync(dir).isDirectory() && existsSync(join(dir, 'projects'))) achadas.push({ conta: nomeDaConta(dir), dir });
      } catch {
        /* ignora */
      }
    }
  } catch {
    /* ignora */
  }
  if (!achadas.length) achadas.push({ conta: 'principal', dir: join(home, '.claude') });
  return achadas.sort((a, b) => (a.conta === 'principal' ? -1 : b.conta === 'principal' ? 1 : a.conta.localeCompare(b.conta)));
}

export const env = {
  port: num(process.env.PORT, 4848),
  host: process.env.HOST || '127.0.0.1',
  prod: process.env.NODE_ENV === 'production',
  contas: detectarContas(),
  bandoUrl: (process.env.BANDO_STATUS_URL || '').replace(/\/+$/, ''),
  bandoToken: process.env.BANDO_STATUS_TOKEN || '',
  bandoPollS: Math.max(2, num(process.env.BANDO_POLL_S, 5)),
  approvalTimeoutS: Math.max(0, num(process.env.MERRY_APPROVAL_TIMEOUT_S, 90)),
  terminalTexto: process.env.MERRY_TERMINAL_TEXTO !== '0',
  checkPids: process.env.MERRY_CHECK_PIDS !== '0',
  allowedHosts: (process.env.MERRY_ALLOWED_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean),
};

/** Descobre a conta pelo caminho do transcript (ele fica dentro da pasta da conta). */
export function contaDoCaminho(p: string | undefined): string {
  if (!p) return env.contas[0].conta;
  const norm = p.replace(/\\/g, '/').toLowerCase();
  const c = env.contas.find((c) => norm.startsWith(c.dir.replace(/\\/g, '/').toLowerCase() + '/'));
  return (c ?? env.contas[0]).conta;
}
