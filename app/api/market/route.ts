import { NextResponse } from 'next/server';
import { readMarket } from '@/lib/chain';

// GET /api/market -> live NAV, feed age, multiplier and pause state for all 13 tokenized stocks. Free, for agents.
export async function GET() {
  try {
    const rows = await readMarket();
    return NextResponse.json(
      { generatedAt: new Date().toISOString(), count: rows.length, rows },
      { headers: { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' } },
    );
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'RPC failed.' }, { status: 502 });
  }
}
