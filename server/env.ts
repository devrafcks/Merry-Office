import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');

const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

export const env = {
  port: num(process.env.PORT, 4848),
  host: process.env.HOST || '127.0.0.1',
  prod: process.env.NODE_ENV === 'production',
  claudeHome: process.env.CLAUDE_HOME || join(homedir(), '.claude'),
  bandoUrl: (process.env.BANDO_STATUS_URL || '').replace(/\/+$/, ''),
  bandoToken: process.env.BANDO_STATUS_TOKEN || '',
  bandoPollS: Math.max(2, num(process.env.BANDO_POLL_S, 5)),
  approvalTimeoutS: Math.max(0, num(process.env.MERRY_APPROVAL_TIMEOUT_S, 90)),
  terminalTexto: process.env.MERRY_TERMINAL_TEXTO !== '0',
  checkPids: process.env.MERRY_CHECK_PIDS !== '0',
  allowedHosts: (process.env.MERRY_ALLOWED_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean),
};
