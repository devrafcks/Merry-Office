// Preço por milhão de tokens (US$), tabela pública da API da Anthropic.
// O Claude Code com assinatura não cobra por token: aqui o valor é uma
// estimativa do que essas sessões custariam na API.

export interface Price {
  input: number;
  output: number;
  /** cache de 5 minutos (padrão 1,25x input) */
  cacheWrite5m?: number;
  /** cache de 1 hora (padrão 2x input) */
  cacheWrite1h?: number;
  /** leitura de cache (padrão 0,1x input) */
  cacheRead?: number;
}

export const PRICES: Record<string, Price> = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-mythos-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50 },
  'claude-fable-5': { input: 10, output: 50 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-opus-4-8': { input: 5, output: 25 },
  'claude-opus-4-7': { input: 5, output: 25 },
  'claude-opus-4-6': { input: 5, output: 25 },
  'claude-opus-4-5': { input: 5, output: 25 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-sonnet-4-5': { input: 3, output: 15 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-haiku-4-5': { input: 1, output: 5 },
};

const FALLBACK: Price = { input: 4, output: 20 };

export function priceFor(model: string): Price {
  if (PRICES[model]) return PRICES[model];
  // aceita ids com sufixo de data ou contexto, como claude-opus-4-5-20251101 ou [1m]
  const base = Object.keys(PRICES)
    .sort((a, b) => b.length - a.length)
    .find((k) => model.startsWith(k));
  return base ? PRICES[base] : FALLBACK;
}

export interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
  speed?: string;
}

export function costOf(model: string, u: Usage): number {
  const p = priceFor(model);
  const write5mPrice = p.cacheWrite5m ?? p.input * 1.25;
  const write1hPrice = p.cacheWrite1h ?? p.input * 2;
  const readPrice = p.cacheRead ?? p.input * 0.1;
  const totalWrite = u.cache_creation_input_tokens ?? 0;
  const w1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const w5m = u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : totalWrite;
  const usd =
    ((u.input_tokens ?? 0) * p.input +
      (u.output_tokens ?? 0) * p.output +
      w5m * write5mPrice +
      w1h * write1hPrice +
      (u.cache_read_input_tokens ?? 0) * readPrice) /
    1_000_000;
  return u.speed === 'fast' ? usd * 2 : usd;
}
