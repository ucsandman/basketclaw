import { NextResponse } from 'next/server';
import { isAddress } from 'viem';
import { swapCalldata } from '@/lib/chain';
import { dashclaw } from '@/lib/dashclaw';
import type { Plan } from '@/lib/plan';
import { STOCKS } from '@/lib/stocks';

export const APPROVED = new Set(['approved', 'running', 'in_progress', 'completed']);

// POST /api/calldata { actionId, plan, to } -> unsigned Aerodrome swaps, one per line.
// Refused for U.S. requests and for requests whose country is unknown. Nothing here is signed or sent.
export async function POST(req: Request) {
  const country = req.headers.get('x-vercel-ip-country');
  if (!country || country === 'US') {
    return NextResponse.json({ error: `Execution material is not available in your jurisdiction (${country ?? 'unknown'}). Coinbase tokenized stocks are for eligible non-U.S. users.` }, { status: 451 });
  }
  const { actionId, plan, to } = (await req.json().catch(() => ({}))) as { actionId?: string; plan?: Plan; to?: string };
  if (!actionId || !plan?.lines?.length) return NextResponse.json({ error: 'actionId and plan required.' }, { status: 400 });
  if (!to || !isAddress(to)) return NextResponse.json({ error: 'A recipient wallet address is required.' }, { status: 400 });
  if (plan.verdict !== 'clear') return NextResponse.json({ error: 'Plan is on hold; clear the flags first.' }, { status: 409 });
  const res = await dashclaw().getAction(actionId);
  const status = (res.action ?? res).status as string;
  if (!APPROVED.has(status)) return NextResponse.json({ error: `Action is ${status}, not approved.` }, { status: 403 });
  const byTicker = new Map(STOCKS.map((s) => [s.ticker, s]));
  const swaps = plan.lines.map((l) => ({ ticker: l.ticker, usd: l.usd, ...swapCalldata(byTicker.get(l.ticker)!, l.usd, { rawOut: BigInt(l.rawOut), tickSpacing: l.tickSpacing }, to as `0x${string}`) }));
  return NextResponse.json({ actionId, country, note: 'Approve USDC to the router first. Sign each swap in your own wallet.', swaps });
}
