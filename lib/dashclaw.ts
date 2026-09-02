import { DashClaw } from 'dashclaw';

export const AGENT_ID = 'basketclaw';

export function dashclaw() {
  const baseUrl = process.env.DASHCLAW_BASE_URL;
  const apiKey = process.env.DASHCLAW_API_KEY;
  if (!baseUrl || !apiKey) throw new Error('DashClaw is not configured (DASHCLAW_BASE_URL, DASHCLAW_API_KEY).');
  return new DashClaw({ baseUrl, apiKey, agentId: AGENT_ID });
}
