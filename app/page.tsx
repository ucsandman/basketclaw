'use client';

import { useEffect, useState } from 'react';
import type { Plan } from '@/lib/plan';

type Approval = { actionId: string; status: string; approveUrl: string; replayUrl: string };
type Swap = { ticker: string; usd: number; to: string; data: string };

const EXAMPLE = 'AI chips and cloud, no Tesla, cap any single name at 30%';

function age(sec: number) {
  return sec < 3600 ? `${Math.round(sec / 60)}m` : sec < 86400 ? `${(sec / 3600).toFixed(1)}h` : `${(sec / 86400).toFixed(1)}d`;
}

export default function Home() {
  const [intent, setIntent] = useState(EXAMPLE);
  const [budget, setBudget] = useState('1000');
  const [busy, setBusy] = useState<'plan' | 'approve' | 'calldata' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [approval, setApproval] = useState<Approval | null>(null);
  const [wallet, setWallet] = useState('');
  const [swaps, setSwaps] = useState<Swap[] | null>(null);

  async function post<T>(url: string, body: unknown): Promise<T> {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
    return json as T;
  }

  async function run(step: 'plan' | 'approve' | 'calldata') {
    setBusy(step);
    setError(null);
    try {
      if (step === 'plan') {
        setApproval(null);
        setSwaps(null);
        setPlan(await post<Plan>('/api/plan', { intent, budgetUsd: Number(budget) }));
      } else if (step === 'approve') {
        setApproval(await post<Approval>('/api/approve', { plan }));
      } else {
        const r = await post<{ swaps: Swap[] }>('/api/calldata', { actionId: approval!.actionId, plan, to: wallet });
        setSwaps(r.swaps);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  // Poll DashClaw while the human decides.
  useEffect(() => {
    if (!approval || approval.status !== 'pending_approval') return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/approve?id=${approval.actionId}`).then((r) => r.json());
      if (r.status && r.status !== 'pending_approval') setApproval((a) => a && { ...a, status: r.status });
    }, 4000);
    return () => clearInterval(t);
  }, [approval]);

  const approved = approval && ['approved', 'running', 'in_progress', 'completed'].includes(approval.status);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-ink-soft">Coinbase tokenized stocks · Base · B20</p>
        <h1 className="mt-2 font-display text-3xl font-black leading-tight sm:text-5xl">
          Say what you want to own.
          <br />
          An agent builds it. A human approves it.
        </h1>
        <p className="mt-4 max-w-2xl text-ink-soft">
          Plain words in, a weighted basket of the 13 tokenized stocks on Base out. Every line is checked live onchain: Chainlink NAV and feed age,
          B20 pause and multiplier state, and an Aerodrome quote against NAV. Nothing executes until a person approves the plan in DashClaw.
        </p>
      </header>

      <section className="ticket rounded p-5">
        <label className="block font-mono text-xs uppercase tracking-widest text-ink-soft" htmlFor="intent">1 · What do you want exposure to?</label>
        <textarea
          id="intent"
          className="mt-2 w-full resize-y rounded border border-paper-edge bg-white p-3 text-base"
          rows={3}
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="block font-mono text-xs uppercase tracking-widest text-ink-soft">Budget (USDC)</span>
            <input className="mt-1 w-40 rounded border border-paper-edge bg-white p-2 font-mono" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </label>
          <button
            className="rounded bg-ink px-5 py-2.5 font-semibold text-paper disabled:opacity-50"
            disabled={busy !== null}
            onClick={() => run('plan')}
          >
            {busy === 'plan' ? 'Reading Base…' : 'Build the basket'}
          </button>
        </div>
      </section>

      {error && <p className="mt-4 rounded border-2 border-bad bg-paper p-3 text-bad">{error}</p>}

      {plan && (
        <section className="ticket mt-6 rounded p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-ink-soft">2 · Plan · {new Date(plan.generatedAt).toUTCString()}</h2>
            <span className={`stamp ${plan.verdict === 'clear' ? 'text-ok' : 'text-warn'}`}>{plan.verdict === 'clear' ? 'Clear to submit' : 'Hold'}</span>
          </div>
          <p className="mt-3 text-ink-soft">{plan.rationale}</p>
          <p className="mt-1 font-mono text-xs text-ink-soft">allocator: {plan.source}</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="font-mono text-xs uppercase tracking-wider text-ink-soft">
                <tr className="border-b border-paper-edge text-left">
                  <th className="py-2 pr-3">Ticker</th>
                  <th className="py-2 pr-3 text-right">Weight</th>
                  <th className="py-2 pr-3 text-right">USDC</th>
                  <th className="py-2 pr-3 text-right">NAV</th>
                  <th className="py-2 pr-3 text-right">Feed age</th>
                  <th className="py-2 pr-3 text-right">Shares</th>
                  <th className="py-2 pr-3 text-right">DEX vs NAV</th>
                  <th className="py-2">Flags</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {plan.lines.map((l) => (
                  <tr key={l.ticker} className="border-b border-paper-edge/60">
                    <td className="py-2 pr-3">
                      <span className="font-semibold">{l.ticker}</span> <span className="font-sans text-ink-soft">{l.name}</span>
                    </td>
                    <td className="py-2 pr-3 text-right">{(l.weight * 100).toFixed(1)}%</td>
                    <td className="py-2 pr-3 text-right">${l.usd.toFixed(2)}</td>
                    <td className="py-2 pr-3 text-right">${l.nav.toFixed(2)}</td>
                    <td className="py-2 pr-3 text-right">{age(l.feedAgeSec)}</td>
                    <td className="py-2 pr-3 text-right">{l.shares > 0 ? l.shares.toFixed(4) : '—'}</td>
                    <td className={`py-2 pr-3 text-right ${Math.abs(l.impactPct) > 1 ? 'text-warn' : ''}`}>{Number.isFinite(l.impactPct) ? `${l.impactPct >= 0 ? '+' : ''}${l.impactPct.toFixed(2)}%` : '—'}</td>
                    <td className="py-2 font-sans">{l.flags.length ? <span className="text-bad">{l.flags.join(', ')}</span> : <span className="text-ok">ok</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="rounded bg-base px-5 py-2.5 font-semibold text-white disabled:opacity-50" disabled={busy !== null || !!approval} onClick={() => run('approve')}>
              {busy === 'approve' ? 'Submitting…' : 'Send to a human for approval'}
            </button>
            <span className="text-sm text-ink-soft">Creates a DashClaw action. Nothing moves until someone approves it.</span>
          </div>
        </section>
      )}

      {approval && (
        <section className="ticket mt-6 rounded p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-ink-soft">3 · Human approval · {approval.actionId}</h2>
            <span className={`stamp ${approved ? 'text-ok' : approval.status === 'pending_approval' ? 'text-warn' : 'text-bad'}`}>{approved ? 'approved' : approval.status.replace('_', ' ')}</span>
          </div>
          <p className="mt-3 text-ink-soft">
            {approval.status === 'pending_approval' ? 'Waiting. ' : ''}
            Decide in <a className="underline" href={approval.approveUrl} target="_blank" rel="noreferrer">DashClaw approvals</a> · <a className="underline" href={approval.replayUrl} target="_blank" rel="noreferrer">replay</a>
          </p>
          {approved && (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block grow">
                <span className="block font-mono text-xs uppercase tracking-widest text-ink-soft">4 · Your wallet (receives the tokens)</span>
                <input className="mt-1 w-full rounded border border-paper-edge bg-white p-2 font-mono" placeholder="0x…" value={wallet} onChange={(e) => setWallet(e.target.value)} />
              </label>
              <button className="rounded bg-ink px-5 py-2.5 font-semibold text-paper disabled:opacity-50" disabled={busy !== null} onClick={() => run('calldata')}>
                {busy === 'calldata' ? 'Building…' : 'Get unsigned swaps'}
              </button>
            </div>
          )}
          {swaps && (
            <div className="mt-4 space-y-2 font-mono text-xs">
              {swaps.map((s) => (
                <details key={s.ticker} className="rounded border border-paper-edge bg-white p-2">
                  <summary>{s.ticker} · ${s.usd.toFixed(2)} · to {s.to}</summary>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all">{s.data}</pre>
                </details>
              ))}
            </div>
          )}
        </section>
      )}

      <footer className="mt-10 text-xs text-ink-soft">
        <p>
          Tokenized stocks issued by Coinbase are available only to eligible users outside the United States. This page never signs or broadcasts a transaction;
          execution material is withheld for U.S. and unknown locations. Not investment advice. <a className="underline" href="/api/market">Live market JSON</a> ·{' '}
          <a className="underline" href="https://github.com/ucsandman/basketclaw">Source</a>
        </p>
      </footer>
    </main>
  );
}
