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
