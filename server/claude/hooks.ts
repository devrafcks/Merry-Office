// Recebe os eventos dos hooks do Claude Code (hooks/merry-hook.mjs) e
// transforma em estados do escritório.
import { randomUUID } from 'node:crypto';
import { trunc } from '../../shared/time.ts';
import { env } from '../env.ts';
import { store } from '../store.ts';
import { describeTool } from './describe.ts';

export interface HookPayload {
  hook_event_name?: string;
  session_id?: string;
  transcript_path?: string;
  cwd?: string;
  tool_name?: string;
  tool_input?: any;
  tool_response?: any;
  error?: string;
  prompt?: string;
  message?: string;
  notification_type?: string;
  source?: string;
  reason?: string;
  [k: string]: unknown;
}

const pensandoTimers = new Map<string, NodeJS.Timeout>();

function limparTimer(sid: string) {
  const t = pensandoTimers.get(sid);
  if (t) clearTimeout(t);
  pensandoTimers.delete(sid);
}

export function handleHook(p: HookPayload) {
  const ev = p.hook_event_name;
  const sid = p.session_id;
  if (!ev || !sid) return;
  const s = store.ensureSession(sid, p.cwd, p.transcript_path);
  const meta = store.metaOf(sid);
  meta.ultimoHook = Date.now();
  s.viaHooks = true;
  store.hooks = { instalados: true, ultimoEvento: new Date().toISOString() };

  switch (ev) {
    case 'SessionStart': {
      if (p.source === 'compact') {
        store.addTerminal(s, 'sistema', 'memória compactada');
        break;
      }
      store.setEstado(s, 'ocioso', 'sessão aberta');
      store.addTerminal(s, 'sistema', `sessão iniciada (${p.source || 'startup'})`);
      break;
    }
    case 'UserPromptSubmit': {
      limparTimer(sid);
      const prompt = String(p.prompt ?? '');
      const tarefa = env.terminalTexto && prompt && !prompt.startsWith('<') ? trunc(prompt, 70) : '';
      store.setEstado(s, 'pensando', 'lendo seu pedido', tarefa);
      if (tarefa) store.addTerminal(s, 'prompt', trunc(prompt, 160));
      break;
    }
    case 'PreToolUse': {
      limparTimer(sid);
      const d = describeTool(String(p.tool_name), p.tool_input);
      if (d.pergunta) store.setEstado(s, 'esperando_voce', d.acao);
      else store.setEstado(s, 'trabalhando', d.acao);
      store.addTerminal(s, 'tool', d.linha);
      break;
    }
    case 'PostToolUse': {
      // espera um pouco antes de mostrar "pensando", para o balão não piscar
      limparTimer(sid);
      pensandoTimers.set(
        sid,
        setTimeout(() => {
          pensandoTimers.delete(sid);
          if (s.estado === 'trabalhando' && !s.pendente) store.setEstado(s, 'pensando', '...');
        }, 2500),
      );
      break;
    }
    case 'PostToolUseFailure': {
      limparTimer(sid);
      const tool = String(p.tool_name ?? 'ferramenta');
      store.setEstado(s, 'erro', trunc(`falhou: ${tool}`, 30));
      store.addTerminal(s, 'erro', trunc(`${tool}: ${String(p.error ?? 'erro')}`, 200));
      break;
    }
    case 'Notification': {
      const msg = String(p.message ?? '');
      const tipo = p.notification_type || '';
      if (tipo === 'permission_prompt' || /permission/i.test(msg)) {
        if (!s.pendente) store.setEstado(s, 'esperando_voce', 'pedindo permissão');
      } else if (tipo === 'elicitation_dialog') {
        store.setEstado(s, 'esperando_voce', 'te fazendo uma pergunta');
      } else if (tipo === 'idle_prompt' || /waiting for your input/i.test(msg)) {
        if (s.estado !== 'terminou' && s.estado !== 'ocioso') store.setEstado(s, 'esperando_voce', 'esperando sua resposta');
      }
      if (msg) store.addTerminal(s, 'sistema', trunc(msg, 160));
      break;
    }
    case 'PreCompact': {
      store.setEstado(s, 'pensando', 'compactando a memória');
      break;
    }
    case 'Stop': {
      limparTimer(sid);
      store.setEstado(s, 'terminou', 'terminou a tarefa');
      store.addTerminal(s, 'sistema', 'turno concluído');
      break;
    }
    case 'SubagentStop': {
      store.addTerminal(s, 'sistema', 'ajudante terminou');
      break;
    }
    case 'SessionEnd': {
      limparTimer(sid);
      store.setEstado(s, 'ocioso', 'sessão encerrada');
      store.addTerminal(s, 'sistema', `sessão encerrada (${p.reason || 'fim'})`);
      meta.encerrada = Date.now();
      break;
    }
  }
}

// ---------- aprovação pelo navegador ----------

type Decisao = 'allow' | 'deny' | null;
const pendentes = new Map<string, { sid: string; tool: string; resolve: (d: Decisao) => void; timer: NodeJS.Timeout }>();

/**
 * Chamado pelo hook PermissionRequest. Se houver uma aba do Merry Office
 * visível, segura o pedido até você aprovar ou negar na tela. Sem ninguém
 * olhando (ou depois do tempo limite), devolve null e o Claude Code mostra
 * o pedido normal no terminal.
 */
export function pedirPermissao(p: HookPayload, signal?: AbortSignal): Promise<Decisao> {
  const sid = p.session_id;
  if (!sid) return Promise.resolve(null);
  limparTimer(sid);
  const s = store.ensureSession(sid, p.cwd, p.transcript_path);
  store.metaOf(sid).ultimoHook = Date.now();
  s.viaHooks = true;
  store.hooks = { instalados: true, ultimoEvento: new Date().toISOString() };
  const tool = String(p.tool_name ?? 'ferramenta');
  const d = describeTool(tool, p.tool_input);

  if (!store.podeAprovar()) {
    store.setEstado(s, 'esperando_voce', 'pedindo permissão');
    store.addTerminal(s, 'sistema', `pediu permissão: ${d.linha}`);
    return Promise.resolve(null);
  }

  const id = randomUUID();
  const agora = Date.now();
  s.pendente = { id, tool, resumo: d.linha, criado: new Date(agora).toISOString(), expira: new Date(agora + env.approvalTimeoutS * 1000).toISOString() };
  store.setEstado(s, 'esperando_voce', trunc(`pedindo permissão: ${tool}`, 30));
  store.addTerminal(s, 'sistema', `pediu permissão: ${d.linha}`);

  return new Promise<Decisao>((resolve) => {
    const timer = setTimeout(() => decidir(id, null), env.approvalTimeoutS * 1000);
    pendentes.set(id, { sid, tool, resolve, timer });
    signal?.addEventListener('abort', () => decidir(id, null));
  });
}

export function decidir(id: string, decisao: Decisao): boolean {
  const p = pendentes.get(id);
  if (!p) return false;
  pendentes.delete(id);
  clearTimeout(p.timer);
  const s = store.sessoes.get(p.sid);
  if (s) {
    s.pendente = undefined;
    if (decisao === 'allow') {
      store.setEstado(s, 'trabalhando', trunc(`usando ${p.tool}`, 30));
      store.addTerminal(s, 'sistema', 'você aprovou pelo Merry Office');
    } else if (decisao === 'deny') {
      store.setEstado(s, 'pensando', 'permissão negada');
      store.addTerminal(s, 'sistema', 'você negou pelo Merry Office');
    } else {
      store.setEstado(s, 'esperando_voce', 'esperando no terminal');
    }
  }
  p.resolve(decisao);
  return true;
}
