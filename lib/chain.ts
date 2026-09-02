import { createPublicClient, http, parseAbi, encodeFunctionData } from 'viem';
import { base } from 'viem/chains';
import { CL_FACTORY, CL_QUOTER, CL_ROUTER, CL_TICK_SPACINGS, STOCKS, TOKEN_DECIMALS, USDC, type Stock } from './stocks.ts';

const client = createPublicClient({
  chain: base,
  transport: http(process.env.BASE_RPC_URL ?? 'https://base-rpc.publicnode.com', { retryCount: 3, retryDelay: 800 }),
});

const B20 = parseAbi([
  'function multiplier() view returns (uint256)',
  'function pausedFeatures() view returns (uint8[])',
]);
const FEED = parseAbi([
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
]);
const FACTORY = parseAbi(['function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)']);
const QUOTER = parseAbi([
  'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, int24 tickSpacing, uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
]);
const ROUTER = parseAbi([
  'function exactInputSingle((address tokenIn, address tokenOut, int24 tickSpacing, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)',
]);

// Chainlink heartbeat is 24h during market hours and the feed freezes off-hours, so a weekend read is legitimately ~60h old.
export const STALE_AFTER_SEC = 3 * 24 * 3600;

export interface Market extends Stock {
  nav: number; // USD per (scaled) share, 8-decimal feed
  updatedAt: number; // unix seconds
  ageSec: number;
  stale: boolean;
  multiplier: number; // WAD-scaled, 1.0 = one token is one share
  paused: boolean;
  pausedFeatures: number[];
}

export async function readMarket(now = Math.floor(Date.now() / 1000)): Promise<Market[]> {
  const res = await client.multicall({
    allowFailure: true,
    contracts: STOCKS.flatMap((s) => [
      { address: s.address, abi: B20, functionName: 'multiplier' } as const,
      { address: s.address, abi: B20, functionName: 'pausedFeatures' } as const,
      { address: s.feed, abi: FEED, functionName: 'latestRoundData' } as const,
    ]),
  });
  if (res.every((r) => r.status === 'failure')) throw new Error('Every read failed: is BASE_RPC_URL a Base mainnet RPC?');
  return STOCKS.map((s, i) => {
    const [m, p, f] = [res[i * 3], res[i * 3 + 1], res[i * 3 + 2]];
    const multiplier = m.status === 'success' ? Number(m.result as bigint) / 1e18 : NaN;
    const pausedFeatures = p.status === 'success' ? (p.result as readonly number[]).map(Number) : [];
    const round = f.status === 'success' ? (f.result as readonly [bigint, bigint, bigint, bigint, bigint]) : null;
    const nav = round ? Number(round[1]) / 1e8 : NaN;
    const updatedAt = round ? Number(round[3]) : 0;
    const ageSec = now - updatedAt;
    return { ...s, nav, updatedAt, ageSec, stale: !round || ageSec > STALE_AFTER_SEC, multiplier, paused: p.status !== 'success' || pausedFeatures.length > 0, pausedFeatures };
  });
}

// Which Slipstream USDC pools exist per token. Found once per process; the deep "equity" pools are tick spacing 10.
const poolSpacings = new Map<string, number[]>();
async function spacingsFor(s: Stock): Promise<number[]> {
  const hit = poolSpacings.get(s.ticker);
  if (hit) return hit;
  const res = await client.multicall({
    allowFailure: true,
    contracts: CL_TICK_SPACINGS.map((ts) => ({ address: CL_FACTORY, abi: FACTORY, functionName: 'getPool', args: [USDC, s.address, ts] }) as const),
  });
  const found = CL_TICK_SPACINGS.filter((_, i) => res[i].status === 'success' && res[i].result !== '0x0000000000000000000000000000000000000000');
  poolSpacings.set(s.ticker, found);
  return found;
}

export interface Quote { rawOut: bigint; tickSpacing: number }

// A pool can exist with no liquidity (most of the 13 do), so "liquid" means a real $100 quote fills. Cached 5 minutes.
let liquidCache: { at: number; tickers: string[] } | null = null;
export async function liquidTickers(): Promise<string[]> {
  if (liquidCache && Date.now() - liquidCache.at < 5 * 60_000) return liquidCache.tickers;
  const tickers: string[] = [];
  for (const s of STOCKS) if ((await quote(s, 100)).rawOut > 0n) tickers.push(s.ticker);
  liquidCache = { at: Date.now(), tickers };
  return tickers;
}

/** Best single-pool Aerodrome Slipstream quote: USDC in -> raw token units out. rawOut 0n when no pool answers. */
export async function quote(s: Stock, usdIn: number): Promise<Quote> {
  if (usdIn <= 0) return { rawOut: 0n, tickSpacing: 0 };
  const amountIn = BigInt(Math.round(usdIn * 1e6));
  let best: Quote = { rawOut: 0n, tickSpacing: 0 };
  for (const tickSpacing of await spacingsFor(s)) {
    try {
      const { result } = await client.simulateContract({ address: CL_QUOTER, abi: QUOTER, functionName: 'quoteExactInputSingle', args: [{ tokenIn: USDC, tokenOut: s.address, amountIn, tickSpacing, sqrtPriceLimitX96: 0n }] });
      if (result[0] > best.rawOut) best = { rawOut: result[0], tickSpacing };
    } catch {
      // pool exists but cannot fill; try the next spacing
    }
  }
  return best;
}

export function rawToShares(raw: bigint, multiplier: number) {
  return (Number(raw) / 10 ** TOKEN_DECIMALS) * multiplier;
}

export function swapCalldata(s: Stock, usdIn: number, q: Quote, to: `0x${string}`, slippageBps = 50) {
  const amountOutMinimum = (q.rawOut * BigInt(10_000 - slippageBps)) / 10_000n;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 20 * 60);
  return {
    to: CL_ROUTER,
    value: '0x0',
    data: encodeFunctionData({
      abi: ROUTER,
      functionName: 'exactInputSingle',
      args: [{ tokenIn: USDC, tokenOut: s.address, tickSpacing: q.tickSpacing, recipient: to, deadline, amountIn: BigInt(Math.round(usdIn * 1e6)), amountOutMinimum, sqrtPriceLimitX96: 0n }],
    }),
  };
}
