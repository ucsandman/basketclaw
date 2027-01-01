import { rulesToWeights } from './rules.ts';
import { STOCKS } from './stocks.ts';

export interface Weights { weights: Record<string, number>; rationale: string; source: string }

const TICKERS = STOCKS.map((s) => s.ticker);

// Vercel AI Gateway, OpenAI-compatible. Auth is AI_GATEWAY_API_KEY, or the deployment's OIDC token (no key to manage).
// On Vercel the OIDC token arrives per request in the x-vercel-oidc-token header; the env var exists only in builds and local dev.
const GATEWAY = 'https://ai-gateway.vercel.sh/v1/chat/completions';
// First model that answers wins. Free-tier models rate-limit account-wide, so the chain is wide; rules are the floor.
export const MODELS = (process.env.LLM_MODEL ?? 'google/gemini-2.5-flash-lite,alibaba/qwen3.5-flash,meta/llama-3.3-70b').split(',').map((m) => m.trim()).filter(Boolean);

/** Drop unknown tickers and non-positive weights, then renormalize to 1. */
export function normalize(raw: { ticker: string; weight: number }[]): Record<string, number> {
  const kept = raw.filter((w) => TICKERS.includes(w.ticker) && Number.isFinite(w.weight) && w.weight > 0);
  const total = kept.reduce((a, w) => a + w.weight, 0);
  if (total <= 0) throw new Error('The request maps to no tokenized stock on Base.');
  return Object.fromEntries(kept.map((w) => [w.ticker, Math.round((w.weight / total) * 1e4) / 1e4]));
}

export async function intentToWeights(intent: string, liquid: string[] = TICKERS, oidcToken?: string | null): Promise<Weights> {
  const token = process.env.AI_GATEWAY_API_KEY || oidcToken || process.env.VERCEL_OIDC_TOKEN;
  const errors: string[] = [];
  for (const model of token ? MODELS : []) {
    try {
      return await askModel(model, token!, intent, liquid);
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (!token) errors.push('no gateway auth (AI_GATEWAY_API_KEY, x-vercel-oidc-token header or VERCEL_OIDC_TOKEN)');
  console.warn('[intent] falling back to rules:', errors.join(' | '));
  return { ...rulesToWeights(intent, liquid), source: 'rules' };
}

async function askModel(model: string, token: string, intent: string, liquid: string[]): Promise<Weights> {
  const res = await fetch(GATEWAY, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: [
            'You allocate a basket across Coinbase tokenized stocks on Base. The only investable names are:',
            ...STOCKS.map((s) => `${s.ticker} (${s.name})${liquid.includes(s.ticker) ? '' : ' [no onchain pool yet]'}`),
            `Names with an onchain USDC pool today: ${liquid.join(', ')}. Prefer them. Only include a name marked [no onchain pool yet] if the user asks for it by name; it will be flagged and hold the plan.`,
            'Translate the user request into target weights that sum to 1. Respect every exclusion and cap in the request literally. If the request names a theme (AI chips, cloud, crypto exposure, EVs, consumer), map it to the names above that fit; leave out names that do not fit rather than padding. Keep the rationale to two sentences and plain words.',
          ].join('\n'),
        },
        { role: 'user', content: intent },
      ],
      tools: [{
        type: 'function',
        function: {
          name: 'set_basket',
          description: 'Return the target basket.',
          parameters: {
            type: 'object',
            properties: {
              weights: { type: 'array', items: { type: 'object', properties: { ticker: { type: 'string', enum: TICKERS }, weight: { type: 'number' } }, required: ['ticker', 'weight'] } },
              rationale: { type: 'string' },
            },
            required: ['weights', 'rationale'],
          },
        },
      }],
      tool_choice: { type: 'function', function: { name: 'set_basket' } },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`LLM ${res.status}: ${body.error?.message ?? 'request failed'}`);
  const args = body.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) throw new Error('No basket returned.');
  const input = JSON.parse(args) as { weights: { ticker: string; weight: number }[]; rationale: string };
  return { weights: normalize(input.weights ?? []), rationale: String(input.rationale ?? ''), source: model };
}
