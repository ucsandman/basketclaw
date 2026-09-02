import { quote as liveQuote, rawToShares, readMarket, type Market, type Quote } from './chain.ts';
import { STOCKS, type Stock } from './stocks.ts';

export const MAX_IMPACT_PCT = 1;

export interface Line {
  ticker: string;
  name: string;
  weight: number;
  usd: number;
  nav: number;
  feedAgeSec: number;
  multiplier: number;
  shares: number;
  dexPrice: number;
  impactPct: number;
  rawOut: string; // bigint as string, reused by /api/calldata
  tickSpacing: number;
  flags: string[];
}

export interface Plan {
  intent: string;
  budgetUsd: number;
  rationale: string;
  source: string; // model id, or 'rules'
  generatedAt: string;
  verdict: 'clear' | 'hold';
  lines: Line[];
}

export interface PlanInput {
  intent: string;
  budgetUsd: number;
  weights: Record<string, number>;
  rationale: string;
  source?: string;
  market?: Market[];
  quote?: (s: Stock, usd: number) => Promise<Quote>;
}

export async function buildPlan({ intent, budgetUsd, weights, rationale, source = 'rules', market, quote = liveQuote }: PlanInput): Promise<Plan> {
  const mkt = market ?? (await readMarket());
  const byTicker = new Map(mkt.map((m) => [m.ticker, m]));
  const lines: Line[] = [];
  for (const s of STOCKS) {
    const weight = weights[s.ticker] ?? 0;
    if (weight <= 0) continue;
    const m = byTicker.get(s.ticker)!;
    const usd = Math.round(weight * budgetUsd * 100) / 100;
    const { rawOut, tickSpacing } = await quote(s, usd);
    const shares = rawToShares(rawOut, m.multiplier);
    const dexPrice = shares > 0 ? usd / shares : NaN;
    const impactPct = Number.isFinite(dexPrice) && m.nav > 0 ? ((dexPrice - m.nav) / m.nav) * 100 : NaN;
    const flags: string[] = [];
    if (m.paused) flags.push('paused');
    if (m.stale) flags.push('stale feed');
    if (rawOut === 0n) flags.push('no onchain pool yet');
    else if (impactPct > MAX_IMPACT_PCT) flags.push(`${impactPct.toFixed(2)}% over NAV`);
    lines.push({ ticker: s.ticker, name: s.name, weight, usd, nav: m.nav, feedAgeSec: m.ageSec, multiplier: m.multiplier, shares, dexPrice, impactPct, rawOut: rawOut.toString(), tickSpacing, flags });
  }
  return {
    intent,
    budgetUsd,
    rationale,
    source,
    generatedAt: new Date().toISOString(),
    verdict: lines.some((l) => l.flags.length) ? 'hold' : 'clear',
    lines,
  };
}
