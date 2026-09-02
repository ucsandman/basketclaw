import Anthropic from '@anthropic-ai/sdk';
import { STOCKS } from './stocks.ts';

export interface Weights { weights: Record<string, number>; rationale: string }

const TICKERS = STOCKS.map((s) => s.ticker);

/** Drop unknown tickers and non-positive weights, then renormalize to 1. */
export function normalize(raw: { ticker: string; weight: number }[]): Record<string, number> {
  const kept = raw.filter((w) => TICKERS.includes(w.ticker) && Number.isFinite(w.weight) && w.weight > 0);
  const total = kept.reduce((a, w) => a + w.weight, 0);
  if (total <= 0) throw new Error('The request maps to no tokenized stock on Base.');
  return Object.fromEntries(kept.map((w) => [w.ticker, Math.round((w.weight / total) * 1e4) / 1e4]));
}

export async function intentToWeights(intent: string): Promise<Weights> {
  const client = new Anthropic();
  const res = await client.messages.create({
    model: 'claude-sonnet-5',
    max_tokens: 1024,
    system: [
      'You allocate a basket across Coinbase tokenized stocks on Base. The only investable names are:',
      ...STOCKS.map((s) => `${s.ticker} (${s.name})`),
      'Translate the user request into target weights that sum to 1. Respect every exclusion and cap in the request literally. If the request names a theme (AI chips, cloud, crypto exposure, EVs, consumer), map it to the names above that fit; leave out names that do not fit rather than padding. Keep the rationale to two sentences and plain words.',
    ].join('\n'),
    messages: [{ role: 'user', content: intent }],
    tools: [{
      name: 'set_basket',
      description: 'Return the target basket.',
      input_schema: {
        type: 'object',
        properties: {
          weights: { type: 'array', items: { type: 'object', properties: { ticker: { type: 'string', enum: TICKERS }, weight: { type: 'number' } }, required: ['ticker', 'weight'] } },
          rationale: { type: 'string' },
        },
        required: ['weights', 'rationale'],
      },
    }],
    tool_choice: { type: 'tool', name: 'set_basket' },
  });
  const call = res.content.find((c) => c.type === 'tool_use');
  if (!call || call.type !== 'tool_use') throw new Error('No basket returned.');
  const input = call.input as { weights: { ticker: string; weight: number }[]; rationale: string };
  return { weights: normalize(input.weights ?? []), rationale: String(input.rationale ?? '') };
}
