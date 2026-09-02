# BasketClaw

Say what you want to own. An agent builds the basket from Coinbase tokenized stocks on Base. A human approves it before anything can execute.

Live: https://basketclaw.vercel.app · Market JSON: https://basketclaw.vercel.app/api/market

Built for the Base Builder Quest: Tokenized Stocks (Sep 2026). Categories: Personalized Index Creation, Agents.

## What happens when you click

1. **Intent to weights.** Your sentence ("AI chips and cloud, no Tesla, cap any name at 30%") goes to Claude with the 13 B20 tickers as the only allowed universe. It returns weights; unknown tickers are dropped and the rest renormalized.
2. **Live onchain checks, one multicall.** For every token: Chainlink NAV (`latestRoundData`) and feed age, B20 `multiplier()` (one token is not always one share), B20 `pausedFeatures()`.
3. **Real quotes.** Each slice is priced through Aerodrome Slipstream (QuoterV2 on the newest CL factory, where the deep tokenized-stock/USDC pools sit at tick spacing 10). The plan shows DEX price against NAV per line.
4. **Verdict.** Any paused token, stale feed (over 3 days), missing pool, or more than 1% over NAV puts the plan on `hold`. Otherwise `clear`.
5. **Human gate.** The plan becomes a DashClaw action in `pending_approval`. The page polls until a person approves or denies it in the DashClaw dashboard.
6. **Execution material, gated.** Only after approval, and only for requests from outside the United States (Vercel country header; unknown counts as blocked, HTTP 451), does `/api/calldata` return unsigned Aerodrome Slipstream `exactInputSingle` transactions. The server never signs or broadcasts anything.

## Run it

```bash
npm install
cp .env.example .env   # fill ANTHROPIC_API_KEY, DASHCLAW_BASE_URL, DASHCLAW_API_KEY
npm run check          # real onchain reads + a live quote + plan logic, no LLM
npm run dev            # http://localhost:3000
```

`npm run check` prints the count it processed (13 market rows, 1 quote, 3 plans) and fails on purpose if a stale feed does not force `hold`.

## API

| Route | Method | Body / query | Returns |
| --- | --- | --- | --- |
| `/api/market` | GET | | NAV, feed age, multiplier, pause state for all 13 tokens. Free, CORS open. |
| `/api/plan` | POST | `{ intent, budgetUsd }` | Plan with lines, flags, verdict. |
| `/api/approve` | POST | `{ plan }` | `{ actionId, status, approveUrl, replayUrl }` |
| `/api/approve` | GET | `?id=` | `{ status }` |
| `/api/calldata` | POST | `{ actionId, plan, to }` | Unsigned swaps. 451 for U.S. or unknown location, 403 unless approved, 409 if the plan is on hold. |

## Contracts read

Token and feed addresses are in `lib/stocks.ts`, from the Base docs. Aerodrome Slipstream CLFactory `0xf8f2…61Ef`, QuoterV2 `0x514c…9259`, SwapRouter `0x698C…A92F`, USDC `0x8335…2913`.

## Compliance note

Tokenized stocks issued by Coinbase are available only to eligible users outside the United States. This project helps people understand and prepare a basket; it withholds execution material from U.S. users and never executes on anyone's behalf. Not investment advice.
