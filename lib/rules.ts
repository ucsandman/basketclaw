// Rule-based intent parser. Used when no LLM answers, so the page always produces a basket.
// ponytail: keyword themes + "no X" exclusions + "cap N%"; add a real parser if intents outgrow this.
import { STOCKS } from './stocks.ts';

const THEMES: Record<string, string[]> = {
  'ai chip': ['NVDAc', 'INTCc', 'SNDKc'],
  chip: ['NVDAc', 'INTCc', 'SNDKc'],
  semi: ['NVDAc', 'INTCc', 'SNDKc'],
  gpu: ['NVDAc'],
  memory: ['SNDKc'],
  storage: ['SNDKc'],
  cloud: ['MSFTc', 'AMZNc', 'GOOGLc'],
  ai: ['NVDAc', 'MSFTc', 'GOOGLc', 'METAc'],
  software: ['MSFTc', 'GOOGLc', 'METAc'],
  crypto: ['COINc', 'CRCLc', 'MSTRc'],
  bitcoin: ['MSTRc', 'COINc'],
  stablecoin: ['CRCLc'],
  exchange: ['COINc'],
  ev: ['TSLAc'],
  electric: ['TSLAc'],
  car: ['TSLAc'],
  space: ['SPCXc'],
  rocket: ['SPCXc'],
  social: ['METAc'],
  ads: ['METAc', 'GOOGLc'],
  search: ['GOOGLc'],
  consumer: ['AAPLc', 'AMZNc', 'TSLAc'],
  retail: ['AMZNc'],
  phone: ['AAPLc'],
  magnificent: ['AAPLc', 'MSFTc', 'GOOGLc', 'AMZNc', 'METAc', 'NVDAc', 'TSLAc'],
  'mag 7': ['AAPLc', 'MSFTc', 'GOOGLc', 'AMZNc', 'METAc', 'NVDAc', 'TSLAc'],
  everything: STOCKS.map((s) => s.ticker),
  all: STOCKS.map((s) => s.ticker),
};

const nameOf = (t: string) => STOCKS.find((s) => s.ticker === t)!.name.toLowerCase();
const mentions = (text: string, t: string) => text.includes(nameOf(t)) || text.includes(t.toLowerCase()) || text.includes(t.slice(0, -1).toLowerCase());

export function rulesToWeights(intent: string, liquid: string[] = STOCKS.map((s) => s.ticker)): { weights: Record<string, number>; rationale: string } {
  const text = intent.toLowerCase();
  // Exclusions: "no tesla", "without meta", "exclude coinbase", "not apple".
  const excluded = new Set<string>();
  for (const m of text.matchAll(/\b(?:no|without|exclude|excluding|not|skip|avoid)\s+([a-z0-9 ,]+?)(?=[.,;]|\band\b|\bcap\b|$)/g)) {
    for (const s of STOCKS) if (mentions(m[1], s.ticker)) excluded.add(s.ticker);
  }
  const body = text.replace(/\b(?:no|without|exclude|excluding|not|skip|avoid)\s+[a-z0-9 ,]+?(?=[.,;]|\band\b|\bcap\b|$)/g, ' ');
  const picks = new Set<string>();
  const themes: string[] = [];
  for (const [k, ts] of Object.entries(THEMES)) if (new RegExp(`\\b${k}`).test(body)) { themes.push(k); ts.forEach((t) => picks.add(t)); }
  for (const s of STOCKS) if (mentions(body, s.ticker)) picks.add(s.ticker);
  for (const t of excluded) picks.delete(t);
  // Theme matches stay onchain-tradeable; a name the user typed explicitly is kept even without a pool (it gets flagged).
  const named = new Set(STOCKS.filter((s) => mentions(body, s.ticker)).map((s) => s.ticker));
  for (const t of picks) if (!liquid.includes(t) && !named.has(t)) picks.delete(t);
  if (picks.size === 0) STOCKS.forEach((s) => !excluded.has(s.ticker) && liquid.includes(s.ticker) && picks.add(s.ticker));
  // Cap: "cap any single name at 30%" / "max 25% each". Equal weights, widened until the cap holds.
  const cap = Number((text.match(/(?:cap|max(?:imum)?|limit)[^0-9%]{0,40}?(\d{1,2})\s*%/) ?? [])[1]) / 100 || 1;
  const pool = liquid.filter((t) => !picks.has(t) && !excluded.has(t));
  while (1 / picks.size > cap + 1e-9 && pool.length) picks.add(pool.shift()!);
  const n = picks.size;
  const weights = Object.fromEntries([...picks].map((t) => [t, Math.round((1 / n) * 1e4) / 1e4]));
  const parts = [`Rule-based basket (no LLM reachable): ${n} names, equal weight`];
  if (themes.length) parts.push(`themes ${themes.join(', ')}`);
  if (excluded.size) parts.push(`excluded ${[...excluded].join(', ')}`);
  if (cap < 1) parts.push(`cap ${Math.round(cap * 100)}%`);
  return { weights, rationale: parts.join('; ') + '.' };
}
