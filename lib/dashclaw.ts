import { DashClaw } from 'dashclaw';

export const AGENT_ID = 'basketclaw';

export function dashclaw() {
  // trim: a value pasted through `vercel env add` on stdin can carry a trailing newline, which DashClaw rejects as a bad key.
  const baseUrl = process.env.DASHCLAW_BASE_URL?.trim();
  const apiKey = process.env.DASHCLAW_API_KEY?.trim();
  if (!baseUrl || !apiKey) throw new Error('DashClaw is not configured (DASHCLAW_BASE_URL, DASHCLAW_API_KEY).');
  return new DashClaw({ baseUrl, apiKey, agentId: AGENT_ID });
}
