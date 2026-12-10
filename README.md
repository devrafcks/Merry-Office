# Merry Office

Escritório virtual 2D num navio pirata, onde você vê ao vivo seus agentes trabalhando: as sessões do Claude Code (de uma ou várias contas) e os bots do bando que rodam no Grok Bot.

![Visão geral do Merry Office](docs/visao-geral.png)

O navio é cortado de lado como uma casa de bonecas. Cada bot tem seu cômodo, cada projeto do Claude Code vira um barquinho navegando ao lado, e cada sessão vira um tripulante nele. Toda a arte é desenhada em código, do nosso jeito: nada de imagens, logos ou personagens oficiais.

## O que ele faz

### Tripulação ao vivo

Cada personagem mostra o que está fazendo num balão de fala, com um estado animado:

| Estado | Como aparece |
| --- | --- |
| trabalhando | digita no laptop soltando vapor, com um sorrisão |
| pensando | mão no queixo e "..." no balão de pensamento |
| esperando você | levanta a placa de "!" e o caracol-telefone toca |
| erro | nuvem de tempestade com raio em cima da cabeça |
| ocioso | dorme (os bots) ou pesca na beira do barco (as sessões) |
| terminou | comemora com a caneca e uma gaivota traz o jornal |

![De perto](docs/personagem.png)

### Três formas de ver

O seletor no canto de cima troca entre **Navio** (a cena), **Quadro** e **Lista** (teclas 1, 2 e 3). A escolha fica salva.

O **Quadro** tem uma coluna por estado, da mais urgente (esperando você) até ociosos, com um cartão por tripulante:

![Quadro do bando](docs/quadro.png)

A **Lista** é uma tabela que ordena por nome, local, estado ou tempo ao clicar no cabeçalho:

![Lista da tripulação](docs/lista.png)

As duas têm filtro (todos, só o bando, só o Claude Code) e busca por nome, barco ou ação.

### Avisos

O título da aba mostra quantos estão esperando você, por exemplo `(2) Merry Office`. O botão de sino liga um som curto e uma notificação do sistema (quando a aba está escondida) sempre que alguém passa a esperar você ou dá erro.

### Barcos do Claude Code

Cada pasta de projeto vira um barquinho com o nome na placa, e cada sessão aberta vira um tripulante nele. Se você usa mais de uma conta do Claude Code, o barco mostra também o nome da conta (por exemplo, `api-jinbe · trabalho`).

### Aprovar ou negar pela tela

Quando uma sessão pede permissão, o pedido aparece no painel com o comando, os botões **Aprovar** e **Negar** e uma barrinha de tempo. Se você não responder, o pedido volta para o terminal do Claude Code.

![Pedido de permissão no painel](docs/aprovacao.png)

### Terminal de cada sessão

O painel mostra as últimas ferramentas usadas, erros e trechos curtos dos pedidos e respostas.

![Terminal da sessão](docs/terminal.png)

### Diário de bordo

A tecla **M** abre o resumo do dia: tarefas concluídas, sessões do Claude hoje, bots ativos, quem precisa de você, a tripulação por estado, conexões e os barcos.

![Diário de bordo](docs/resumo.png)

### Dia e noite

O céu segue o horário de São Paulo, com pôr do sol, estrelas e lanternas acesas à noite.

| Pôr do sol | Noite |
| --- | --- |
| ![Pôr do sol](docs/por-do-sol.png) | ![Noite](docs/noite.png) |

### Navegação

- **Roda do mouse**: zoom no ponto onde está o cursor.
- **Clicar e arrastar**: move a tela para qualquer lado.
- **Duplo clique** ou botão "ver tudo": volta para o navio inteiro.
- **Clique num personagem**: abre o painel com a ação atual, há quanto tempo está nesse estado, último sinal e a linha do tempo. Os horários são de Brasília e mostram também há quanto tempo foi (por exemplo `há 5 min · 09:57`), com o dia quando não for hoje.
- **Log Pose** (bússola no topo): aponta para quem precisa de você.

| Tecla | O que faz |
| --- | --- |
| P | Leva a câmera até o próximo que precisa de você |
| 1, 2, 3 | Navio, Quadro, Lista |
| M | Diário de bordo (resumo do dia) |
| T | Terminal de uma sessão do Claude Code |
| + e - | Zoom |
| 0 | Ver o navio inteiro |
| Esc | Fecha o painel, o resumo ou volta o zoom |

## Como rodar

Requisitos: Node 22 ou mais novo e pnpm.

```bash
pnpm install
pnpm dev
```

Abra http://localhost:4848.

- **Modo demo**: http://localhost:4848/?mock=1 mostra todo mundo animado sem precisar de nada rodando.
- **Outro horário**: `?hora=21` (noite) ou `?hora=18` (pôr do sol).
- **Links diretos**: `?sel=bot:luffy&foco=1` abre o painel de alguém já com zoom; `&aba=terminal` abre no terminal; `?resumo=1` abre o diário; `?visao=quadro` ou `?visao=lista` abre direto nessas visualizações.

### Deixar sempre ligado (Windows)

```bash
pnpm autostart:install   # coloca na inicialização do Windows e já liga agora
pnpm autostart:status    # mostra se está instalado e rodando
pnpm autostart:remove    # tira da inicialização e desliga
```

Não precisa de administrador: o instalador põe um atalho `Merry Office.vbs` na pasta de Inicialização do seu usuário. Ele liga sozinho quando você entra no Windows, sem janela de terminal, e reinicia o servidor se ele cair.

Se o PowerShell disser que não conhece o `pnpm`, rode os scripts direto com o Node: `node scripts/autostart.mjs install` (ou `status`, `remove`).

Depois de mudar o código, rode `pnpm autostart:install` de novo para reiniciar com a versão nova (o build é refeito sozinho). O log fica em `logs/merry.log`. Antes de instalar, feche o `pnpm dev`, porque os dois usam a porta 4848. Para rodar o mesmo supervisor em primeiro plano: `pnpm sempre`.

No Linux ou macOS, rode `pnpm sempre` num serviço (systemd, launchd ou pm2), ou use o Docker (abaixo).

## Claude Code

O Merry Office lê as sessões de dois jeitos, que funcionam juntos:

1. **Arquivos locais** (funciona sem instalar nada): sessões abertas (`sessions/*.json`) e transcripts (`projects/**/*.jsonl`).
2. **Hooks** (tempo real e aprovação pela tela).

### Várias contas

Cada conta do Claude Code tem sua própria pasta de configuração. O Merry Office acompanha automaticamente `~/.claude` (conta "principal") e qualquer `~/.claude-algumacoisa` (conta "algumacoisa"), que é o que você usa com `CLAUDE_CONFIG_DIR`. Exemplo para abrir uma segunda conta:

```powershell
$env:CLAUDE_CONFIG_DIR = "$HOME\.claude-trabalho"; claude
```

Se as pastas estiverem em outro lugar, liste no `.env`:

```
CLAUDE_HOMES=principal=C:/Users/voce/.claude,trabalho=D:/contas/.claude-trabalho
```

As sessões do Claude no app desktop (aba Code) também gravam em `~/.claude`, então aparecem junto.

### Hooks

```bash
pnpm hooks:install                    # instala em todas as contas encontradas
pnpm hooks:install --dir D:/x/.claude # só numa pasta
pnpm hooks:test                       # simula uma sessão (com o servidor ligado)
pnpm hooks:uninstall                  # remove só os hooks do Merry Office
```

O instalador faz backup do `settings.json`, não apaga nada do que já existe e pode ser rodado de novo sem duplicar. Se você mover a pasta do projeto, rode `pnpm hooks:install` de novo. Sessões que já estavam abertas passam a mandar eventos depois de reiniciadas.

Eventos usados: SessionStart, SessionEnd, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, PermissionRequest, Notification, PreCompact, Stop e SubagentStop. O hook nunca trava o Claude Code: se o Merry Office estiver desligado, ele sai em silêncio.

A aprovação pela tela só segura o pedido quando o Merry Office está aberto e visível no navegador, por até 90 segundos (`MERRY_APPROVAL_TIMEOUT_S` no `.env`; `0` desliga). Com a aba fechada, o pedido vai direto para o terminal.

## Bando (bots do Grok Bot)

Cada bot manda o próprio estado para o Worker **bando-status** no Cloudflare. O servidor local consulta o Worker a cada 5 segundos, e o navegador nunca vê o token.

- **URL do Worker**: https://bando-status.coachup.workers.dev
- **Token**: segredo `BANDO_STATUS_TOKEN` no Worker e a mesma linha no `.env` deste projeto (que não vai para o git).

### Como um bot manda o status

```bash
curl -X POST https://bando-status.coachup.workers.dev/status \
  -H "Authorization: Bearer $BANDO_STATUS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"agent":"luffy","estado":"trabalhando","acao":"revisando PR #312","tarefa":"deploy do SaaS"}'
```

PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri https://bando-status.coachup.workers.dev/status -Headers @{ Authorization = "Bearer $env:BANDO_STATUS_TOKEN" } -ContentType 'application/json' -Body '{"agent":"luffy","estado":"trabalhando","acao":"revisando PR #312"}'
```

JavaScript (dentro do bot):

```js
await fetch('https://bando-status.coachup.workers.dev/status', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.BANDO_STATUS_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ agent: 'nami', estado: 'trabalhando', acao: 'caçando freelas' }),
});
```

Python:

```python
import os, requests
requests.post("https://bando-status.coachup.workers.dev/status",
    headers={"Authorization": f"Bearer {os.environ['BANDO_STATUS_TOKEN']}"},
    json={"agent": "sanji", "estado": "terminou", "acao": "vaga publicada"})
```

| Campo | Obrigatório | Valores |
| --- | --- | --- |
| `agent` | sim | id do bot: letras minúsculas, números, `-` ou `_` |
| `estado` | sim | `trabalhando`, `pensando`, `esperando_voce`, `erro`, `ocioso`, `terminou` |
| `acao` | não | texto curto para o balão (até 140 caracteres) |
| `tarefa` | não | título da tarefa (até 140 caracteres) |
| `ts` | não | data ISO; sem ela, vale a hora de chegada |

### A tripulação é automática

Ninguém aparece só por estar cadastrado: **um bot entra no navio quando manda o primeiro status e sai quando é excluído**. Não precisa mexer em nada no Merry Office para criar ou tirar alguém.

Para o bot criar o próprio boneco, mande um `perfil` junto com o status (basta uma vez; ele fica guardado):

```bash
curl -X POST https://bando-status.coachup.workers.dev/status \
  -H "Authorization: Bearer $BANDO_STATUS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"agent":"pesquisa","estado":"trabalhando","acao":"lendo relatórios","perfil":{"nome":"Grok Pesquisa","funcao":"Pesquisa de mercado","lugar":"reuniao","acessorio":"oculos_cientista","cor":"#7a52e0","cabelo":"#e8e8e8"}}'
```

| Campo do perfil | Valores |
| --- | --- |
| `nome`, `funcao` | texto (até 40 e 80 caracteres) |
| `lugar` | um dos lugares do navio (lista em Tripulação, abaixo) |
| `acessorio` | um dos acessórios (lista em Tripulação, abaixo) |
| `cor`, `cabelo` | cor em `#rrggbb` (roupa e cabelo) |
| `cabeloLongo` | `true` ou `false` |

Sem perfil, vale o visual do `agents.config.ts` (se o id estiver lá) ou um padrão: convés, bandana e uma cor tirada do id.

Para tirar um bot do navio quando ele for excluído no Grok Bot:

```bash
curl -X DELETE https://bando-status.coachup.workers.dev/agents/pesquisa \
  -H "Authorization: Bearer $BANDO_STATUS_TOKEN"
```

Também dá para remover pela tela: clique no bot e use **Remover do navio** no fim do painel. Se ele mandar status de novo depois, ele volta.

### Bot no mesmo computador

Um bot que roda nesta máquina pode mandar o status (e o perfil) direto para o Merry Office, sem passar pelo Worker, e se excluir com `DELETE http://localhost:4848/api/agents/<id>`. É o mesmo formato e o mesmo token, só muda o endereço:

```bash
curl -X POST http://localhost:4848/api/status \
  -H "Authorization: Bearer $BANDO_STATUS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"agent":"zoro","estado":"trabalhando","acao":"agendando post"}'
```

Bots em outros computadores ou na nuvem usam o Worker, porque o localhost só é acessível desta máquina.

### Rotas do Worker

Outras rotas (com o mesmo token): `GET /agents` (último estado, perfil e 50 eventos de cada bot), `GET /stream` (Server-Sent Events) e `DELETE /agents/<id>` (tira o bot do navio). Um bot que fica 30 minutos sem mandar nada passa para ocioso. O Worker guarda só estado, ação curta e título da tarefa, nunca conteúdo de conversa.

### Manutenção do Worker

```bash
pnpm worker:deploy          # publica de novo o Worker
pnpm worker:token --novo    # gera outro token, grava no Worker e no .env sem mostrar na tela
pnpm worker:dev             # roda o Worker localmente na porta 8787
```

O Worker usa um Durable Object (funciona no plano grátis do Cloudflare), no lugar do KV, que aceita só mil gravações por dia.

Depois de publicar uma versão nova, o Durable Object pode continuar com o código antigo enquanto recebe consultas sem parar. Se uma rota nova responder "rota não encontrada", desligue o Merry Office por uns dois minutos (`pnpm autostart:remove`) e ligue de novo (`pnpm autostart:install`).

## Tripulação

`agents.config.ts` guarda o visual padrão dos bots que você já conhece (nome, função, lugar, acessório e cores). Ele não faz ninguém aparecer: o bot só entra quando manda status. O `id` precisa ser o mesmo que o bot manda no campo `agent`, e o perfil que o próprio bot mandar vale por cima do que estiver aqui.

- Lugares: `figura_proa`, `pomar`, `cabine`, `cozinha`, `leitura`, `bancada`, `porao`, `enfermaria`, `gavea`, `vigia`, `reuniao`, `conves`.
- Acessórios: `chapeu_palha`, `tres_espadas`, `pirulito`, `oculos_cientista`, `tangerina`, `megafone`, `livro`, `jornal`, `oculos_escuros`, `boina`, `colar_contas`, `gorro_pelucia`, `luneta`, `prancheta`, `bandana`.

## Docker (opcional)

```bash
pnpm up      # docker compose up -d --build (reinicia sozinho)
pnpm down
```

O container lê `~/.claude` só para leitura e escuta apenas em 127.0.0.1:4848. Se a pasta estiver em outro lugar, defina `CLAUDE_DIR` antes do `pnpm up`.

## Segurança e privacidade

- Roda só em localhost (porta 4848). Pedidos com outro Host são recusados, e os botões de aprovar exigem origem local.
- Nenhuma telemetria. As fontes vêm do próprio pacote, sem chamadas externas.
- Tokens ficam no `.env`, que está no `.gitignore`.
- A cena mostra só estado e ação curta. O terminal do painel mostra trechos curtos; para ver só ferramentas e estados, use `MERRY_TERMINAL_TEXTO=0` no `.env`.
- O hook não envia o resultado das ferramentas para o servidor local.

## Estrutura

```
agents.config.ts      tripulação (edite à vontade)
hooks/merry-hook.mjs  hook chamado pelo Claude Code
scripts/              hooks, supervisor, tarefa do Windows, token do Worker, simulação
server/               servidor local (Hono): hooks, leitura do ~/.claude, ponte com o Worker, SSE
shared/               tipos e horário de São Paulo
src/                  front (React + PixiJS)
  scene/              navio, céu, mar, personagens, barcos, gaivotas e câmera
  ui/                 barra superior, Log Pose, painel, terminal, diário
worker/               Worker bando-status (Cloudflare)
docs/                 fotos do README (geradas do modo demo)
```

## Créditos

Ideia de capturar as sessões do Claude Code por hooks inspirada no [Habblaud](https://habblaud.com/en) (licença MIT), usado apenas como referência; o código deste projeto foi escrito do zero.

Projeto de fã, sem relação com os donos de One Piece. Licença MIT.
