import { trunc } from '../../shared/time.ts';

const base = (p: unknown) => (p ? String(p).split(/[\\/]/).filter(Boolean).pop() || '' : '');

function categoriaComando(cmd: string): string {
  const c = cmd.trim();
  const pr = c.match(/gh\s+pr\s+(?:view|diff|checkout|review)\s+#?(\d+)/);
  if (pr) return `lendo PR #${pr[1]}`;
  if (/\b(vitest|jest|pytest|playwright|mocha|cypress)\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\bgo test\b|\bcargo test\b/.test(c)) return 'rodando testes';
  const git = c.match(/\bgit\s+(\w+)/);
  if (git) {
    const sub = git[1];
    if (sub === 'commit') return 'fazendo commit';
    if (sub === 'push') return 'enviando pro GitHub';
    if (sub === 'pull' || sub === 'fetch') return 'puxando do GitHub';
    if (sub === 'diff' || sub === 'log' || sub === 'status' || sub === 'show') return 'olhando o git';
    return 'mexendo no git';
  }
  if (/\bgh\s+pr\b/.test(c)) return 'mexendo em PR';
  if (/\b(npm|pnpm|yarn|bun)\s+(install|add|i)\b|\bpip install\b/.test(c)) return 'instalando pacotes';
  if (/\b(tsc|build|compile|cargo build|go build)\b/.test(c)) return 'compilando';
  if (/\b(lint|eslint|prettier|biome)\b/.test(c)) return 'arrumando o código';
  if (/\b(dev|serve|start)\b/.test(c)) return 'subindo servidor';
  if (/\b(curl|wget|Invoke-WebRequest)\b/.test(c)) return 'chamando uma API';
  if (/\bdocker\b/.test(c)) return 'mexendo no Docker';
  if (/\bwrangler\b/.test(c)) return 'mexendo no Cloudflare';
  if (/^(ls|dir|cat|head|tail|find|grep|rg|Get-ChildItem|Get-Content)\b/.test(c)) return 'explorando arquivos';
  return 'rodando comando';
}

function nomeMcp(tool: string): string {
  const parts = tool.split('__');
  let srv = parts[1] || 'ferramenta';
  // remove ids gerados (uuid) e prefixos internos
  if (/^[0-9a-f-]{20,}$/i.test(srv)) srv = parts[2]?.split('_')[0] || 'conector';
  srv = srv.replace(/^ccd_|^claude[-_]/, '').replace(/[-_]/g, ' ');
  return srv;
}

export interface ToolDescription {
  /** frase curta para o balão (sem código nem dados) */
  acao: string;
  /** linha para o terminal do painel lateral */
  linha: string;
  /** a ferramenta pede uma resposta sua */
  pergunta?: boolean;
}

export function describeTool(tool: string, input: any = {}): ToolDescription {
  const i = input || {};
  switch (tool) {
    case 'Bash':
    case 'PowerShell': {
      const cmd = String(i.command ?? '');
      return { acao: categoriaComando(cmd), linha: `$ ${trunc(cmd.split('\n')[0], 110)}` };
    }
    case 'Read':
      return { acao: trunc(`lendo ${base(i.file_path)}`, 30), linha: `Read ${base(i.file_path)}` };
    case 'Edit':
    case 'MultiEdit':
      return { acao: trunc(`editando ${base(i.file_path)}`, 30), linha: `Edit ${base(i.file_path)}` };
    case 'Write':
      return { acao: trunc(`escrevendo ${base(i.file_path)}`, 30), linha: `Write ${base(i.file_path)}` };
    case 'NotebookEdit':
      return { acao: 'editando notebook', linha: `NotebookEdit ${base(i.notebook_path)}` };
    case 'Grep':
      return { acao: 'procurando no código', linha: `Grep "${trunc(String(i.pattern ?? ''), 50)}"` };
    case 'Glob':
      return { acao: 'procurando arquivos', linha: `Glob ${trunc(String(i.pattern ?? ''), 50)}` };
    case 'WebFetch':
      return { acao: 'lendo uma página', linha: `WebFetch ${trunc(String(i.url ?? ''), 80)}` };
    case 'WebSearch':
      return { acao: 'pesquisando na web', linha: `WebSearch "${trunc(String(i.query ?? ''), 60)}"` };
    case 'Task':
    case 'Agent':
      return { acao: 'chamando um ajudante', linha: `Agent ${trunc(String(i.description ?? ''), 60)}` };
    case 'TodoWrite':
      return { acao: 'organizando tarefas', linha: 'TodoWrite' };
    case 'AskUserQuestion':
      return { acao: 'te fazendo uma pergunta', linha: 'AskUserQuestion', pergunta: true };
    case 'ExitPlanMode':
      return { acao: 'mostrando o plano', linha: 'ExitPlanMode', pergunta: true };
    case 'Skill':
      return { acao: 'consultando uma skill', linha: `Skill ${trunc(String(i.skill ?? ''), 40)}` };
    case 'ToolSearch':
      return { acao: 'procurando ferramentas', linha: 'ToolSearch' };
  }
  if (tool.startsWith('mcp__')) {
    if (tool.includes('update_plan')) return { acao: 'organizando tarefas', linha: 'update_plan' };
    if (tool.includes('wrap_up')) return { acao: 'fechando a tarefa', linha: 'wrap_up' };
    if (/Browser|chrome/i.test(tool)) return { acao: 'mexendo no navegador', linha: tool.split('__').pop() || tool };
    return { acao: trunc(`usando ${nomeMcp(tool)}`, 30), linha: tool.split('__').slice(1).join(' / ') };
  }
  return { acao: trunc(`usando ${tool}`, 30), linha: tool };
}
