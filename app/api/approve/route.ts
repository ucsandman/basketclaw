import { NextResponse } from 'next/server';
import { dashclaw } from '@/lib/dashclaw';
import type { Plan } from '@/lib/plan';

// POST /api/approve { plan } -> DashClaw action awaiting a human. GET /api/approve?id= -> current status.
export async function POST(req: Request) {
  const { plan } = (await req.json().catch(() => ({}))) as { plan?: Plan };
  if (!plan?.lines?.length) return NextResponse.json({ error: 'No plan.' }, { status: 400 });
  const dc = dashclaw();
  const summary = plan.lines.map((l) => `${l.ticker} ${(l.weight * 100).toFixed(1)}% $${l.usd.toFixed(2)}`).join(', ');
  const common = {
    action_type: 'trade_plan',
    declared_goal: `Buy a $${plan.budgetUsd.toFixed(2)} basket of Coinbase tokenized stocks on Base via Aerodrome: ${summary}`,
    risk_score: plan.verdict === 'clear' ? 45 : 80,
    reversible: false,
    target: 'aerodrome:base',
    systems_touched: ['base', 'aerodrome', 'b20'],
  };
  try {
    const guard = await dc.guard({ ...common, act: { kind: 'onchain', request: { chain: 'eip155:8453', lines: plan.lines.length } } });
    if (guard.decision === 'block') return NextResponse.json({ error: guard.reason ?? 'Blocked by policy.' }, { status: 403 });
    const created = await dc.createAction({
      ...common,
      status: 'pending_approval',
      input_summary: plan.intent,
      output_summary: `verdict=${plan.verdict}; ${plan.lines.flatMap((l) => l.flags.map((f) => `${l.ticker}: ${f}`)).join('; ') || 'no flags'}`,
      metadata: { guard_decision_id: guard.decision_id, verdict: plan.verdict, budget_usd: plan.budgetUsd, lines: plan.lines.map((l) => ({ ticker: l.ticker, weight: l.weight, usd: l.usd })) },
    });
    const action = created.action ?? created;
    return NextResponse.json({ actionId: action.action_id, status: action.status, approveUrl: `${dc.baseUrl}/approvals`, replayUrl: `${dc.baseUrl}/replay/${action.action_id}` });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'DashClaw failed.' }, { status: 502 });
  }
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  try {
    const res = await dashclaw().getAction(id);
    const action = res.action ?? res;
    return NextResponse.json({ actionId: id, status: action.status, approvedBy: action.approved_by ?? null, reasoning: action.approval_reasoning ?? null });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'DashClaw failed.' }, { status: 502 });
  }
}
