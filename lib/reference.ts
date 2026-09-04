// Off-chain reference price per underlying share from Yahoo Finance's keyless v8 chart endpoint
// (verified live 2026-09-04; endpoint shape lifted from lajosdeme/watchtower markets.go, MIT).
// Used beside the Chainlink NAV: the feed freezes off-hours and can fail, this does not.
import type { Stock } from './stocks';

export interface Reference { refPrice: number; refAt: number } // USD per share, unix seconds

// Tokenized tickers are the underlying symbol plus a trailing "c". SpaceX has no public listing.
export function underlying(s: Stock): string | null {
  if (s.ticker === 'SPCXc') return null;
  return s.ticker.replace(/c$/, '');
}

async function one(symbol: string): Promise<Reference | null> {
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=1d&interval=1d`, {
      headers: { 'user-agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8_000),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const meta = (await res.json())?.chart?.result?.[0]?.meta;
    const refPrice = Number(meta?.regularMarketPrice);
    const refAt = Number(meta?.regularMarketTime);
    return Number.isFinite(refPrice) && refPrice > 0 ? { refPrice, refAt } : null;
  } catch {
    return null;
  }
}

export async function referencePrices(stocks: Stock[]): Promise<Map<string, Reference>> {
  const out = new Map<string, Reference>();
  await Promise.all(
    stocks.map(async (s) => {
      const sym = underlying(s);
      if (!sym) return;
      const r = await one(sym);
      if (r) out.set(s.ticker, r);
    }),
  );
  return out;
}
