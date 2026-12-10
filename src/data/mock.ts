// Modo demo (?mock=1): todo mundo animado, sem servidor, hooks nem Worker.
import { AGENTS } from '../../agents.config.ts';
import type { BotState, Estado, SessionState, Snapshot, TerminalLine } from '../../shared/types.ts';
import { diaSP } from '../../shared/time.ts';

const ACOES: Record<string, string[]> = {
  luffy: ['revisando PR #312', 'alinhando o time', 'aprovando deploy', 'lendo PR #318'],
  nami: ['caçando freelas', 'mandando proposta', 'negociando valor', 'mapeando leads'],
  vegapunk: ['desenhando o roadmap', 'escrevendo spec', 'priorizando backlog'],
  rodrigo: ['planejando campanha', 'lendo métricas', 'revisando post'],
  sanji: ['triando currículos', 'publicando vaga', 'marcando entrevista'],
  robin: ['lendo o Slack da T2', 'resumindo canais', 'respondendo thread'],
  morgans: ['farejando notícias', 'montando o jornal', 'checando fontes'],
  franky: ['treinando modelo', 'limpando dados', 'montando dashboard'],
  luca: ['ajustando o layout', 'desenhando tela nova', 'polindo animação'],
  jinbe: ['migrando o banco', 'otimizando query', 'subindo a API'],
  law: ['rodando testes', 'caçando bug', 'escrevendo teste e2e'],
  zoro: ['postando no LinkedIn', 'respondendo comentários', 'agendando post'],
  smoker: ['auditando LGPD', 'revisando acessos', 'varrendo segredos'],
  belinda: ['organizando a agenda', 'preparando a pauta', 'confirmando reunião'],
};

const ACOES_CLAUDE = ['editando App.tsx', 'rodando testes', 'lendo PR #312', 'procurando no código', 'fazendo commit', 'instalando pacotes', 'compilando', 'lendo schema.sql'];

const PROJETOS: { projeto: string; sessoes: string[] }[] = [
  { projeto: 'merry-office', sessoes: ['Cena do navio', 'Worker do bando'] },
  { projeto: 't2-saas', sessoes: ['Checkout novo'] },
  { projeto: 'site-luca', sessoes: ['Landing page', 'Blog', 'SEO'] },
  { projeto: 'api-jinbe', sessoes: ['Migração do banco'] },
];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const iso = (msAtras = 0) => new Date(Date.now() - msAtras).toISOString();

function estadoAleatorio(): Estado {
  const r = Math.random();
  if (r < 0.38) return 'trabalhando';
  if (r < 0.55) return 'pensando';
  if (r < 0.65) return 'esperando_voce';
  if (r < 0.71) return 'erro';
  if (r < 0.86) return 'ocioso';
  return 'terminou';
}

function acaoPara(estado: Estado, lista: string[]): string {
  switch (estado) {
    case 'pensando':
      return '...';
    case 'esperando_voce':
      return pick(['pedindo aprovação', 'te chamando', 'esperando sua resposta']);
    case 'erro':
      return pick(['deu ruim no deploy', 'teste quebrou', 'API fora do ar']);
    case 'ocioso':
      return 'cochilando';
    case 'terminou':
      return 'terminou a tarefa';
    default:
      return pick(lista);
  }
}

export function createMock() {
  const ESTADOS_INICIAIS: Estado[] = ['trabalhando', 'esperando_voce', 'pensando', 'erro', 'ocioso', 'terminou', 'trabalhando'];
  const bots: BotState[] = AGENTS.map((a, i) => {
    const estado = ESTADOS_INICIAIS[i % ESTADOS_INICIAIS.length];
    const acao = a.id === 'zoro' ? 'cochilando' : acaoPara(estado, ACOES[a.id] ?? ['trabalhando']);
    const e = a.id === 'zoro' ? 'ocioso' : estado;
    const desde = iso(Math.random() * 40 * 60_000);
    return { id: a.id, estado: e, acao, tarefa: undefined, desde, atualizado: desde, eventos: [{ ts: desde, estado: e, acao }] };
  });

  let n = 0;
  const sessoes: SessionState[] = [];
  for (const p of PROJETOS) {
    for (const nome of p.sessoes) {
      n++;
      const estado = n === 2 ? 'esperando_voce' : estadoAleatorio();
      const acao = acaoPara(estado, ACOES_CLAUDE);
      const desde = iso(Math.random() * 20 * 60_000);
      const terminal: TerminalLine[] = [
        { ts: iso(300_000), tipo: 'prompt', texto: `continua a tarefa "${nome}"` },
        { ts: iso(280_000), tipo: 'texto', texto: 'Vou olhar o código antes de mexer.' },
        { ts: iso(260_000), tipo: 'tool', texto: 'Read src/App.tsx' },
        { ts: iso(200_000), tipo: 'tool', texto: '$ pnpm test' },
        { ts: iso(180_000), tipo: 'erro', texto: '1 teste falhou: soma.test.ts' },
        { ts: iso(120_000), tipo: 'tool', texto: 'Edit soma.ts' },
        { ts: iso(60_000), tipo: 'tool', texto: '$ pnpm test' },
      ];
      sessoes.push({
        id: `demo-${n}`,
        projeto: p.projeto,
        cwd: `~/projetos/${p.projeto}`,
        nome,
        estado,
        acao,
        tarefa: nome,
        desde,
        atualizado: desde,
        eventos: [{ ts: desde, estado, acao }],
        terminal,
        tokensHoje: Math.round(200_000 + Math.random() * 3_000_000),
        custoHoje: Math.random() * 4,
        viaHooks: true,
        pendente:
          n === 2
            ? { id: 'demo-perm', tool: 'Bash', resumo: '$ git push origin main', criado: iso(20_000), expira: new Date(Date.now() + 90_000).toISOString() }
            : undefined,
      });
    }
  }

  const stats = {
    data: diaSP(),
    input: 18_400,
    output: 912_000,
    cacheWrite: 2_140_000,
    cacheRead: 31_800_000,
    total: 0,
    custo: 0,
    porModelo: {} as Record<string, { tokens: number; custo: number }>,
    tarefasConcluidas: 7,
    sessoesHoje: sessoes.length,
  };

  function mudar(alvo: BotState | SessionState, estado: Estado, acao: string) {
    const ts = iso();
    if (alvo.estado !== estado) {
      alvo.desde = ts;
      if (estado === 'terminou') stats.tarefasConcluidas++;
    }
    alvo.estado = estado;
    alvo.acao = acao;
    alvo.atualizado = ts;
    alvo.eventos.unshift({ ts, estado, acao });
    alvo.eventos.length = Math.min(alvo.eventos.length, 50);
  }

  function passo() {
    // de vez em quando alguém muda de estado
    for (const b of bots) {
      if (b.id === 'zoro' && Math.random() < 0.85) continue;
      if (Math.random() < 0.08) {
        const e = estadoAleatorio();
        mudar(b, e, acaoPara(e, ACOES[b.id] ?? ['trabalhando']));
      }
    }
    for (const s of sessoes) {
      if (s.pendente) continue;
      if (Math.random() < 0.07) {
        const e = estadoAleatorio();
        mudar(s, e, acaoPara(e, ACOES_CLAUDE));
        if (e === 'trabalhando') s.terminal.push({ ts: iso(), tipo: 'tool', texto: s.acao });
        if (s.terminal.length > 150) s.terminal.shift();
      }
    }
    stats.output += Math.round(Math.random() * 900);
    stats.cacheRead += Math.round(Math.random() * 30_000);
    stats.cacheWrite += Math.round(Math.random() * 2000);
    stats.total = stats.input + stats.output + stats.cacheWrite + stats.cacheRead;
    stats.custo = (stats.input * 4 + stats.output * 20 + stats.cacheWrite * 8 + stats.cacheRead * 0.2) / 1_000_000;
    stats.porModelo = {
      'claude-opus-5-5': { tokens: Math.round(stats.total * 0.82), custo: stats.custo * 0.9 },
      'claude-sonnet-5-5': { tokens: Math.round(stats.total * 0.18), custo: stats.custo * 0.1 },
    };
  }
  passo();

  return {
    passo,
    snapshot(): Snapshot {
      return {
        bots: bots.map((b) => ({ ...b })),
        sessoes: sessoes.map((s) => ({ ...s, terminal: [...s.terminal] })),
        stats: { ...stats },
        bando: { configurado: true, online: true },
        hooks: { instalados: true, ultimoEvento: iso() },
        aprovacaoPeloNavegador: true,
        agora: iso(),
      };
    },
    decidir(id: string, decisao: 'allow' | 'deny') {
      const s = sessoes.find((x) => x.pendente?.id === id);
      if (!s) return;
      s.pendente = undefined;
      s.terminal.push({ ts: iso(), tipo: 'sistema', texto: decisao === 'allow' ? 'você aprovou pelo Merry Office' : 'você negou pelo Merry Office' });
      mudar(s, decisao === 'allow' ? 'trabalhando' : 'pensando', decisao === 'allow' ? 'enviando pro GitHub' : 'permissão negada');
      // volta a pedir daqui a pouco, para dar para testar de novo
      setTimeout(() => {
        s.pendente = { id: `demo-perm-${Date.now()}`, tool: 'Bash', resumo: '$ rm -rf dist && pnpm build', criado: iso(), expira: new Date(Date.now() + 90_000).toISOString() };
        mudar(s, 'esperando_voce', 'pedindo permissão: Bash');
      }, 15_000);
    },
  };
}
