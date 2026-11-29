// The only place XP and coins are paid (docs/10). Server only, service role, idempotent:
// one award per (user, kind, ref_id, date); a retry or an outbox resend never pays twice.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { levelFromXp, titleFor } from "./levels";
import { capped, type XpTable } from "./xp";

export type Admin = SupabaseClient;
export type Award = { kind: string; refId: string; date: string; refTable?: string; xp?: number; coins?: number; note?: string };
export type Paid = { kind: string; xp: number; coins: number; note?: string };
export type LevelInfo = { level: number; title: string; levelUp: boolean };

export async function award(db: Admin, userId: string, a: Award, table: XpTable): Promise<(Paid & { level?: LevelInfo }) | null> {
  const rule = (table as Record<string, { xp: number; cap: number | null; coins?: number }>)[a.kind];
  let xp = a.xp ?? rule?.xp ?? 0;
  const coins = a.coins ?? rule?.coins ?? 0;
  if (rule?.cap != null) {
    const { data } = await db.from("xp_events").select("xp").eq("user_id", userId).eq("kind", a.kind).eq("date", a.date);
    const already = (data ?? []).reduce((s, r) => s + (r.xp as number), 0);
    xp = capped(xp, already, rule.cap);
  }
  const { data: ins, error } = await db
    .from("xp_events")
    .upsert(
      { user_id: userId, date: a.date, kind: a.kind, xp, coins, ref_table: a.refTable ?? null, ref_id: a.refId, note: a.note ?? null },
      { onConflict: "user_id,kind,ref_id,date", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw new Error(`award ${a.kind}: ${error.message}`);
  if (!ins?.length) return null; // already paid
  if (!xp && !coins) return { kind: a.kind, xp: 0, coins: 0, note: a.note };
  const level = await addToState(db, userId, xp, coins);
  return { kind: a.kind, xp, coins, note: a.note, level };
}

/** Adds XP/coins atomically, then keeps level, title and XP-into-level in step. */
export async function addToState(db: Admin, userId: string, xp: number, coins: number): Promise<LevelInfo> {
  const { data, error } = await db.rpc("game_add", { p_user: userId, p_xp: xp, p_coins: coins });
  if (error) throw new Error(`game_add: ${error.message}`);
  const st = (Array.isArray(data) ? data[0] : data) as { level: number; xp_total: number; xp_into_level: number; title: string };
  const l = levelFromXp(st.xp_total);
  const title = titleFor(l.level);
  if (l.level !== st.level || l.into !== st.xp_into_level || title !== st.title) {
    await db.from("game_state").update({ level: l.level, xp_into_level: l.into, title }).eq("user_id", userId);
  }
  return { level: l.level, title, levelUp: l.level > st.level };
}
