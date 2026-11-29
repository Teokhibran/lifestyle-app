// Records a failed Claude call (best effort: never throws). Read them with psql: select * from app_errors.
import Anthropic from "@anthropic-ai/sdk";
import type { Session } from "./session";

export async function logError(db: Session["supabase"], userId: string, route: string, e: unknown, shown: string) {
  try {
    const status = e instanceof Anthropic.APIError ? e.status ?? null : null;
    const kind = e instanceof Error ? e.name || "Error" : typeof e;
    const detail = e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500);
    await db.from("app_errors").insert({ user_id: userId, route, status, message: shown, detail: `${kind}: ${detail}` });
  } catch {
    // Logging must never turn into a second error.
  }
}

/** What to tell the user when a Claude call fails: specific when it's something they can fix. */
export function claudeErrorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message.includes("ANTHROPIC_API_KEY")) return "Claude isn't set up yet (no API key on the server).";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return "The Claude API key isn't working. Make a new key and run ./scripts/set-anthropic-key.sh again.";
  if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message))
    return "Your Anthropic account is out of credit. Add credit at console.anthropic.com → Billing, then try again.";
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError) return "Claude is busy right now. Try again in a minute.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach Claude. Try again.";
  return fallback;
}
