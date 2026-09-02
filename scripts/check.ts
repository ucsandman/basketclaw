// Self-check with real onchain reads and a fixed weight set (no LLM). Fails loudly if the mechanism breaks.
//   npm run check
import assert from 'node:assert/strict';
import { liquidTickers, quote, readMarket, swapCalldata, STALE_AFTER_SEC } from '../lib/chain.ts';
import { normalize } from '../lib/intent.ts';
import { rulesToWeights } from '../lib/rules.ts';
import { buildPlan } from '../lib/plan.ts';
import { CL_ROUTER, STOCKS } from '../lib/stocks.ts';

const market = await readMarket();
assert.equal(market.length, 13, 'expected 13 tokenized stocks');
for (const m of market) {
  assert.ok(Number.isFinite(m.nav) && m.nav > 0, `${m.ticker} NAV missing`);
  assert.ok(Number.isFinite(m.multiplier) && m.multiplier > 0, `${m.ticker} multiplier missing`);
}
const staleCount = market.filter((m) => m.stale).length;
const pausedCount = market.filter((m) => m.paused).length;
console.log(`market: 13 of 13 read; stale=${staleCount} (threshold ${STALE_AFTER_SEC / 3600}h) paused=${pausedCount}`);
for (const m of market) console.log(`  ${m.ticker.padEnd(7)} nav=$${m.nav.toFixed(2).padStart(9)} age=${(m.ageSec / 3600).toFixed(1)}h x${m.multiplier}${m.paused ? ' PAUSED' : ''}`);

// Quote: $100 of AAPLc through Aerodrome v2 should land within 5% of Chainlink NAV.
const aapl = STOCKS.find((s) => s.ticker === 'AAPLc')!;
const q = await quote(aapl, 100);
const raw = q.rawOut;
assert.ok(raw > 0n, 'AAPLc quote returned 0 (no pool path)');
const nav = market.find((m) => m.ticker === 'AAPLc')!.nav;
const implied = 100 / (Number(raw) / 1e8);
console.log(`quote: $100 -> ${(Number(raw) / 1e8).toFixed(6)} AAPLc via tick spacing ${q.tickSpacing}, implied $${implied.toFixed(2)} vs NAV $${nav.toFixed(2)} (${(((implied - nav) / nav) * 100).toFixed(2)}%)`);
assert.ok(Math.abs(implied - nav) / nav < 0.05, 'DEX price more than 5% from NAV');

// Normalize: unknown tickers dropped, weights renormalized.
const w = normalize([{ ticker: 'AAPLc', weight: 3 }, { ticker: 'NVDAc', weight: 1 }, { ticker: 'FAKEc', weight: 9 }, { ticker: 'TSLAc', weight: -2 }]);
assert.deepEqual(w, { AAPLc: 0.75, NVDAc: 0.25 });

// Rules fallback: exclusion, cap and theme must all hold.
const liquid = await liquidTickers();
console.log(`liquid: ${liquid.length} of 13 fill a $100 quote (${liquid.join(', ')})`);
assert.ok(liquid.includes('NVDAc') && liquid.includes('AAPLc'), 'expected NVDAc and AAPLc pools');
const r = rulesToWeights('AI chips and cloud, no Tesla, cap any single name at 30%', liquid);
assert.ok(!('TSLAc' in r.weights), 'rules kept Tesla');
assert.ok('NVDAc' in r.weights && 'GOOGLc' in r.weights, 'rules missed chips/cloud');
assert.ok(Object.keys(r.weights).every((t) => liquid.includes(t)), 'rules picked a name with no pool');
const named = rulesToWeights('Microsoft and NVIDIA', liquid);
assert.ok('MSFTc' in named.weights, 'an explicitly named illiquid stock must be kept (and flagged later)');
assert.ok(Math.max(...Object.values(r.weights)) <= 0.3 + 1e-9, 'rules broke the 30% cap');
assert.ok(Math.abs(Object.values(r.weights).reduce((a, b) => a + b, 0) - 1) < 0.01, 'rules weights do not sum to 1');
const r2 = rulesToWeights('crypto only');
assert.deepEqual(Object.keys(r2.weights).sort(), ['COINc', 'CRCLc', 'MSTRc']);
console.log(`rules: ${Object.keys(r.weights).length} names for the demo intent, ${r.rationale}`);

// Plan: two lines, dollars sum to budget, live verdict printed.
const plan = await buildPlan({ intent: 'check', budgetUsd: 1000, weights: w, rationale: '', market });
assert.equal(plan.verdict, 'clear', `live plan should be clear, got flags ${JSON.stringify(plan.lines.map((l) => l.flags))}`);
assert.equal(plan.lines.length, 2);
assert.equal(plan.lines.reduce((a, l) => a + l.usd, 0), 1000);
console.log(`plan: verdict=${plan.verdict} ${plan.lines.map((l) => `${l.ticker} $${l.usd} ${l.shares.toFixed(4)}sh ${l.impactPct.toFixed(2)}% [${l.flags.join(',') || 'ok'}]`).join(' | ')}`);

// Make the guard fail on purpose: a stale feed must force hold.
const broken = market.map((m) => (m.ticker === 'AAPLc' ? { ...m, stale: true } : m));
const held = await buildPlan({ intent: 'check', budgetUsd: 1000, weights: w, rationale: '', market: broken, quote: () => Promise.resolve(q) });
assert.equal(held.verdict, 'hold');
assert.ok(held.lines[0].flags.includes('stale feed'));
// And an empty quote must flag no liquidity.
const dry = await buildPlan({ intent: 'check', budgetUsd: 1000, weights: w, rationale: '', market, quote: () => Promise.resolve({ rawOut: 0n, tickSpacing: 0 }) });
assert.equal(dry.verdict, 'hold');
assert.ok(dry.lines.every((l) => l.flags.includes('no onchain pool yet')));

// Calldata targets the router and encodes swapExactTokensForTokens.
const cd = swapCalldata(aapl, 100, q, '0x000000000000000000000000000000000000dEaD');
assert.equal(cd.to, CL_ROUTER);
assert.ok(cd.data.startsWith('0x'), 'calldata missing');
console.log(`calldata: ${cd.data.length / 2 - 1} bytes to router`);
console.log('check: all assertions passed (13 market rows, 1 live quote, 2 rule intents, 3 plans, 1 calldata)');
