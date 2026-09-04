import { NextResponse } from 'next/server';
import { readMarket } from '@/lib/chain';
import { referencePrices } from '@/lib/reference';
import { STOCKS } from '@/lib/stocks';

// GET /api/market -> live NAV, feed age, multiplier and pause state for all 13 tokenized stocks, plus an
// off-chain Yahoo reference price per underlying share and the NAV drift against it. Free, for agents.
export async function GET() {
  try {
    const [rows, refs] = await Promise.all([readMarket(), referencePrices(STOCKS)]);
    const withRef = rows.map((r) => {
      const ref = refs.get(r.ticker);
      const expected = ref && Number.isFinite(r.multiplier) ? ref.refPrice * r.multiplier : NaN;
      const driftPct = ref && Number.isFinite(r.nav) && expected > 0 ? ((r.nav - expected) / expected) * 100 : null;
      return { ...r, refPrice: ref?.refPrice ?? null, refAt: ref?.refAt ?? null, driftPct };
    });
    return NextResponse.json(
      { generatedAt: new Date().toISOString(), count: withRef.length, referenced: refs.size, rows: withRef },
      { headers: { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' } },
    );
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'RPC failed.' }, { status: 502 });
  }
}
