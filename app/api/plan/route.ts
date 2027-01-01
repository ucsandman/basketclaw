import { NextResponse } from 'next/server';
import { liquidTickers } from '@/lib/chain';
import { intentToWeights } from '@/lib/intent';
import { buildPlan } from '@/lib/plan';

export const maxDuration = 60;

// POST /api/plan { intent: string, budgetUsd: number } -> Plan
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const intent = String(body.intent ?? '').trim().slice(0, 1000);
  const budgetUsd = Number(body.budgetUsd);
  if (intent.length < 3) return NextResponse.json({ error: 'Describe the exposure you want.' }, { status: 400 });
  if (!Number.isFinite(budgetUsd) || budgetUsd < 1 || budgetUsd > 1_000_000) return NextResponse.json({ error: 'Budget must be between $1 and $1,000,000.' }, { status: 400 });
  try {
    const liquid = await liquidTickers();
    const { weights, rationale, source } = await intentToWeights(intent, liquid, req.headers.get('x-vercel-oidc-token'));
    const plan = await buildPlan({ intent, budgetUsd, weights, rationale, source });
    return NextResponse.json(plan);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Plan failed.' }, { status: 502 });
  }
}
