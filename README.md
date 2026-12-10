# Merry Office

Escritório virtual 2D num navio pirata, onde você vê ao vivo seus agentes trabalhando: as sessões do Claude Code e os bots do bando que rodam no Grok Bot.

O navio é cortado de lado como uma casa de bonecas. Cada bot tem seu cômodo (cozinha, cabine do capitão, porão, gávea...), cada projeto do Claude Code vira um barquinho navegando ao lado e cada sessão vira um tripulante nele. Os personagens digitam soltando vapor, pensam com "..." no balão, levantam a placa de "!" com o caracol-telefone tocando quando esperam você, ganham uma nuvem de tempestade quando dá erro, dormem ou pescam quando estão ociosos e comemoram com caneca quando terminam. Uma gaivota traz o jornal a cada tarefa concluída.

Toda a arte é desenhada em código, do nosso jeito. Nada de imagens, logos ou personagens oficiais: a vibe é inspirada, a arte é nossa.

## Como rodar

Requisitos: Node 22 ou mais novo e pnpm.

```bash
pnpm install
pnpm dev
```

Abra http://localhost:4848 (ou http://merry.localhost:4848).

- **Modo demo**: http://localhost:4848/?mock=1 mostra todo mundo animado sem precisar de nada rodando.
- **Testar outro horário**: `?hora=21` (noite com lanternas), `?hora=18` (pôr do sol). Sem esse parâmetro, o céu segue o horário de São Paulo.

Para deixar rodando como produção, sem o modo de desenvolvimento: `pnpm build` e depois `pnpm start`.

### Atalhos

| Tecla | O que faz |
| --- | --- |
| P | Vai para o próximo que precisa de você (esperando ou com erro) |
| M | Resumo do dia (tokens, custo, tarefas, quem precisa de você) |
| T | Abre o terminal de uma sessão do Claude Code |
| Esc | Fecha o painel ou o resumo |

Clique em qualquer personagem para abrir o painel com nome, função, tarefa atual, últimos eventos e há quanto tempo ele está no estado. A Log Pose na barra de cima aponta para quem precisa de você.

## Claude Code

O Merry Office lê as sessões de dois jeitos, e os dois funcionam juntos:

1. **Arquivos locais** em `~/.claude` (funciona sem instalar nada): sessões abertas (`sessions/*.json`), transcripts (`projects/**/*.jsonl`), tokens e custo do dia.
2. **Hooks** (mais preciso e em tempo real, e permite aprovar pedidos pela tela).

### Instalar, testar e remover os hooks

```bash
pnpm hooks:install     # adiciona os hooks em ~/.claude/settings.json
pnpm hooks:test        # simula uma sessão para ver no escritório (com o pnpm dev rodando)
pnpm hooks:uninstall   # remove só os hooks do Merry Office
```

O instalador faz backup do `settings.json` (arquivo `settings.json.merry-backup-...` na mesma pasta), não apaga nada do que já existe e pode ser rodado de novo sem duplicar. Se você mover a pasta do projeto, rode `pnpm hooks:install` de novo para atualizar o caminho. Sessões que já estavam abertas passam a mandar eventos depois de reiniciadas.

Eventos usados: SessionStart, SessionEnd, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, PermissionRequest, Notification, PreCompact, Stop e SubagentStop. O hook (`hooks/merry-hook.mjs`) nunca trava o Claude Code: se o Merry Office estiver desligado, ele sai em silêncio.

### Aprovar ou negar pela tela

Quando uma sessão pede permissão e o Merry Office está aberto e visível no navegador, o pedido aparece no painel com os botões **Aprovar** e **Negar**. Se você não responder em 90 segundos (ou se a aba estiver escondida), o pedido volta para o terminal do Claude Code como sempre. Para mudar o tempo, use `MERRY_APPROVAL_TIMEOUT_S` no `.env`; `0` desliga a aprovação pelo navegador.

### Tokens e custo

O custo é uma estimativa pelo preço público da API (tabela em `shared/pricing.ts`), somando os campos de uso dos transcripts do dia no horário de São Paulo. Quem usa o Claude Code com assinatura não paga por token.

## Bando (bots do Grok Bot)

Os bots mandam o próprio estado para o Worker **bando-status** no Cloudflare. O servidor local consulta o Worker a cada 5 segundos e o navegador nunca vê o token.

- **URL do Worker**: https://bando-status.coachup.workers.dev
- **Token**: segredo `BANDO_STATUS_TOKEN` no Worker e a mesma linha no `.env` deste projeto (que não vai para o git).

### Como um bot manda o status

```bash
curl -X POST https://bando-status.coachup.workers.dev/status \
  -H "Authorization: Bearer $BANDO_STATUS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"agent":"luffy","estado":"trabalhando","acao":"revisando PR #312","tarefa":"deploy do SaaS","ts":"2026-12-10T15:30:00Z"}'
```

No PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri https://bando-status.coachup.workers.dev/status -Headers @{ Authorization = "Bearer $env:BANDO_STATUS_TOKEN" } -ContentType 'application/json' -Body '{"agent":"luffy","estado":"trabalhando","acao":"revisando PR #312"}'
```

Campos:

| Campo | Obrigatório | Valores |
| --- | --- | --- |
| `agent` | sim | id do bot no `agents.config.ts` (luffy, nami, vegapunk, rodrigo, sanji, robin, morgans, franky, luca, jinbe, law, zoro, smoker, belinda) |
| `estado` | sim | `trabalhando`, `pensando`, `esperando_voce`, `erro`, `ocioso`, `terminou` |
| `acao` | não | texto curto para o balão (até 140 caracteres) |
| `tarefa` | não | título da tarefa (até 140 caracteres) |
| `ts` | não | data ISO; sem ela, vale a hora de chegada |

Outras rotas (todas com o mesmo token):

- `GET /agents`: último estado de cada bot e os 50 eventos recentes
- `GET /stream`: Server-Sent Events com cada mudança

Regras do Worker: um bot que fica 30 minutos sem mandar nada passa para ocioso; são guardados só o último estado e os 50 eventos recentes de cada bot; nada de conteúdo de conversa, só estado, ação curta e título da tarefa.

### Manutenção do Worker

```bash
pnpm worker:deploy          # publica de novo o Worker (pasta worker/)
pnpm worker:token --novo    # gera outro token, grava no Worker e no .env sem mostrar na tela
pnpm worker:dev             # roda o Worker localmente na porta 8787
```

O Worker usa um Durable Object com armazenamento próprio (funciona no plano grátis do Cloudflare). Foi escolhido no lugar do KV porque o KV grátis aceita só mil gravações por dia, pouco para 14 bots mandando status.

## Tripulação

Edite `agents.config.ts` para mudar nome, função, lugar no navio, acessório e cores de cada bot. O `id` precisa ser o mesmo que o bot manda no campo `agent`.

Lugares: `figura_proa`, `pomar`, `cabine`, `cozinha`, `leitura`, `bancada`, `porao`, `enfermaria`, `gavea`, `vigia`, `reuniao`.

Acessórios: `chapeu_palha`, `tres_espadas`, `pirulito`, `oculos_cientista`, `tangerina`, `megafone`, `livro`, `jornal`, `oculos_escuros`, `boina`, `colar_contas`, `gorro_pelucia`, `luneta`, `prancheta`.

## Docker (opcional)

Para deixar rodando sempre, com reinício automático:

```bash
pnpm up      # docker compose up -d --build
pnpm down    # para o container
```

O container lê `~/.claude` só para leitura e escuta apenas em 127.0.0.1:4848. Se a pasta do Claude Code estiver em outro lugar, defina `CLAUDE_DIR` antes do `pnpm up`.

## Segurança e privacidade

- Roda só em localhost (porta 4848). Pedidos com outro Host são recusados, e os botões de aprovar exigem origem local.
- Nenhuma telemetria. As fontes vêm do próprio pacote, sem chamadas externas.
- Tokens ficam no `.env`, que está no `.gitignore`.
- O escritório mostra só estado e ação curta. O terminal do painel lateral mostra trechos curtos dos seus pedidos e das respostas; para ver só ferramentas e estados, use `MERRY_TERMINAL_TEXTO=0` no `.env`.
- O hook não envia o resultado das ferramentas para o servidor local.

## Estrutura

```
agents.config.ts      tripulação (edite à vontade)
hooks/merry-hook.mjs  hook chamado pelo Claude Code
scripts/              instalar hooks, simular sessão, token do Worker
server/               servidor local (Hono): hooks, leitura do ~/.claude, ponte com o Worker, SSE
shared/               tipos, preços e horário de São Paulo
src/                  front (React + PixiJS)
  scene/              navio, céu, mar, personagens, barcos e gaivotas
  ui/                 barra superior, Log Pose, painel, terminal, resumo
worker/               Worker bando-status (Cloudflare)
```

## Créditos

Ideia de capturar as sessões do Claude Code por hooks inspirada no [Habblaud](https://habblaud.com/en) (licença MIT), usado apenas como referência; o código deste projeto foi escrito do zero.

Projeto de fã, sem relação com os donos de One Piece. Licença MIT.
