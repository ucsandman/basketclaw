# BasketClaw design (2026-09-02)

Entry for the Base Builder Quest "Tokenized Stocks" (deadline Sep 9, 2026). Category fit: Personalized Index Creation + Agents.

## What it does

A user types what exposure they want in plain words and a dollar budget. An agent (an LLM through Vercel AI Gateway; every Anthropic key on this machine was out of credit on build day) turns that into weights across the 13 Coinbase tokenized stocks on Base. The server then reads, live and onchain:

- Chainlink NAV per share (`latestRoundData`, 8 decimals) and feed age
- B20 `multiplier()` and `pausedFeatures()` per token
- Aerodrome Slipstream QuoterV2 quote for each slice (newest CLFactory, tick spacing 10 pools), giving DEX price and impact versus NAV

and returns a plan: per-line shares, cost, DEX vs NAV, plus flags (paused, stale feed, impact over 1%). A plan with any flag is `hold`; otherwise `clear`.

The plan is then submitted to DashClaw as a `pending_approval` action. A human approves or denies in the DashClaw dashboard. Only after approval does `/api/calldata` return unsigned Aerodrome Slipstream swap calldata, and only when the request's Vercel country header is present and not `US` (HTTP 451 otherwise). Nothing is ever signed or broadcast by the server.

## Why the U.S. gate is real, not decorative

The quest excludes "projects that enable trading for U.S. users". Reads and quotes are not trades. Execution material (calldata) is refused for U.S. IPs and for unknown country (local dev). The demo, recorded from the U.S., shows the 451.

## Files

- `lib/stocks.ts` token, feed, router addresses
- `lib/chain.ts` viem reads: market snapshot (multicall) and quote
- `lib/intent.ts` gateway tool-call: intent text -> validated weights
- `lib/plan.ts` weights + market + quotes -> plan with flags
- `app/api/plan/route.ts` POST {intent, budgetUsd} -> plan; `app/api/market/route.ts` GET snapshot (free JSON for agents)
- `app/api/approve/route.ts` POST plan -> DashClaw action; GET ?id -> status
- `app/api/calldata/route.ts` GET ?id -> unsigned swaps, gated
- `app/page.tsx` the one screen
- `scripts/check.ts` runnable self-check with a fixed weight set (no LLM)

## Out of scope (v1)

Index token contract, fiat onramp, wallet connect, x402 pricing, scheduled multiplier lookahead, MCP server.
