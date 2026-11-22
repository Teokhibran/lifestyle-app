// Claude token use this month, from the assistant rows in `messages`.
import { estimateCost } from "@/lib/claude/client";
import type { Session } from "./session";

export type MonthUsage = {
  month: string; // YYYY-MM
  calls: number;
  tokens_in: number;
  tokens_out: number;
  tokens_cache_read: number;
  tokens_cache_write: number;
  est_cost: number | null; // USD
};

export async function monthUsage(db: Session["supabase"], userId: string, month: string): Promise<MonthUsage> {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const { data, error } = await db
    .from("messages")
    .select("model, tokens_in, tokens_out, tokens_cache_read, tokens_cache_write")
    .eq("user_id", userId)
    .eq("role", "assistant")
    .gte("date", `${month}-01`)
    .lt("date", `${next}-01`)
    .limit(10000);
  if (error) throw new Error(error.message);
  const u: MonthUsage = { month, calls: 0, tokens_in: 0, tokens_out: 0, tokens_cache_read: 0, tokens_cache_write: 0, est_cost: 0 };
  for (const r of data ?? []) {
    if (r.tokens_in == null) continue;
    u.calls++;
    u.tokens_in += r.tokens_in ?? 0;
    u.tokens_out += r.tokens_out ?? 0;
    u.tokens_cache_read += r.tokens_cache_read ?? 0;
    u.tokens_cache_write += r.tokens_cache_write ?? 0;
    const c = estimateCost(r.model ?? "", {
      input: r.tokens_in ?? 0,
      output: r.tokens_out ?? 0,
      cacheRead: r.tokens_cache_read ?? 0,
      cacheWrite: r.tokens_cache_write ?? 0,
    });
    u.est_cost = c == null || u.est_cost == null ? null : u.est_cost + c;
  }
  if (u.est_cost != null) u.est_cost = Math.round(u.est_cost * 10000) / 10000;
  return u;
}

type UsageRow = {
  model: string | null;
  calls: number;
  tokens_in: number;
  tokens_out: number;
  tokens_cache_read: number;
  tokens_cache_write: number;
};

/** Estimated Claude spend this month for the whole household (both members), in USD. */
export async function householdMonthSpend(
  db: Session["supabase"],
  month: string,
): Promise<{ spent: number; calls: number }> {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const { data, error } = await db.rpc("household_claude_usage", { p_from: `${month}-01`, p_to: `${month}-${last}` });
  if (error) throw new Error(error.message);
  let spent = 0;
  let calls = 0;
  for (const r of (data ?? []) as UsageRow[]) {
    calls += Number(r.calls);
    const u = {
      input: Number(r.tokens_in),
      output: Number(r.tokens_out),
      cacheRead: Number(r.tokens_cache_read),
      cacheWrite: Number(r.tokens_cache_write),
    };
    // Unknown model: count it at the priciest known rate so the cap errs on the safe side.
    spent += estimateCost(r.model ?? "", u) ?? estimateCost("claude-opus-5-5", u) ?? 0;
  }
  return { spent: Math.round(spent * 10000) / 10000, calls };
}
