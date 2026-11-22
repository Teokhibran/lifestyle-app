// Anthropic client, server only. The key comes from ANTHROPIC_API_KEY.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// Haiku by default: cheapest, fine for food logging (Teo, Nov 22: keep spend around $3).
export const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

/** Monthly spending cap for the whole household, in USD (estimate). 0 or unset = no cap. */
export const SPEND_CAP_USD = Number(process.env.CLAUDE_SPEND_CAP_USD ?? "3") || 0;

let client: Anthropic | null = null;
export function anthropic(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  client ??= new Anthropic({ maxRetries: 2, timeout: 50_000 });
  return client;
}

// USD per million tokens (cache write = 5-minute TTL). Used for the Usage page estimate.
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};

export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };

export function estimateCost(model: string, u: Usage): number | null {
  const p = PRICES[model];
  if (!p) return null;
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1e6;
}
