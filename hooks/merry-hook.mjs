#!/usr/bin/env node
// Hook do Claude Code para o Merry Office.
// Lê o evento em JSON pelo stdin e repassa para o servidor local.
// Nunca bloqueia o Claude Code: se o Merry Office estiver desligado, sai em silêncio.
//
// PermissionRequest é o único caso que espera resposta: se você tiver o
// Merry Office aberto na tela, ele aguarda você aprovar ou negar no navegador.
// Sem resposta, não imprime nada e o Claude Code pergunta no terminal como sempre.

const BASE = process.env.MERRY_URL || 'http://127.0.0.1:4848';
const evento = process.argv[2] || '';

function lerStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (data += c));
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
    setTimeout(() => resolve(data), 3000);
  });
}

async function main() {
  const raw = await lerStdin();
  let payload;
  try {
    payload = JSON.parse(raw || '{}');
  } catch {
    return;
  }
  if (!payload.hook_event_name && evento) payload.hook_event_name = evento;
  const nome = payload.hook_event_name;

  // não manda o conteúdo das respostas das ferramentas, só o que importa
  delete payload.tool_response;

  if (nome === 'PermissionRequest') {
    const timeoutS = Number(process.env.MERRY_HOOK_MAX_S || 125);
    try {
      const res = await fetch(`${BASE}/api/hooks/permission`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutS * 1000),
      });
      const { decision } = await res.json();
      if (decision === 'allow' || decision === 'deny') {
        const out = {
          hookSpecificOutput: {
            hookEventName: 'PermissionRequest',
            decision:
              decision === 'allow' ? { behavior: 'allow' } : { behavior: 'deny', message: 'Negado por você no Merry Office' },
          },
        };
        process.stdout.write(JSON.stringify(out));
      }
    } catch {
      /* Merry Office desligado ou sem resposta: segue o fluxo normal */
    }
    return;
  }

  try {
    await fetch(`${BASE}/api/hooks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    /* desligado: ignora */
  }
}

main().finally(() => process.exit(0));
