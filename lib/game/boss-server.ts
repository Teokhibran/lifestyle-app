// Household boss on the server (service role): live damage from both people's data (counts only),
// settling at the wrap or after Saturday, rewards and loot (docs/10).
import "server-only";
import { addDays, weekdayKey } from "@/lib/dates";
import { adminClient } from "@/lib/supabase/admin";
import { award } from "./award";
import { bossDamage, bossName, bossReward, damagePct, hits, LOOT, type BossDamage, type MemberWeek } from "./boss";
import { allMeals, kcalState, proteinHit, trained } from "./day";
import { gameCtx, householdOf, householdWeeks, rangeFacts, type Ctx } from "./engine";

export type BossView = {
  week_start: string;
  name: string;
  pct: number;
  damage: BossDamage;
  by_user: Record<string, MemberWeek & { hits: number; name?: string }>;
  result: "win" | "lose" | null;
  loot: string | null;
  spend: number;
  budget: number | null;
  days_left: number;
};

export async function computeBoss(c: Ctx, week: string): Promise<BossView | null> {
  const hh = await householdOf(c);
  if (!hh) return null;
  const db = c.db;
  const { data: existing } = await db.from("bosses").select("*").eq("household_id", hh.id).eq("week_start", week).maybeSingle();
  const end = addDays(week, 6);
  const by: BossView["by_user"] = {};
  for (const uid of hh.members) {
    const mc = uid === c.userId ? c : await gameCtx(uid, db);
    const to = mc.today < end ? mc.today : end;
    const facts = to >= week ? await rangeFacts(mc, week, to) : [];
    const planned = [0, 1, 2, 3, 4, 5, 6].filter((i) => (mc.s.schedule?.[weekdayKey(addDays(week, i))] ?? "rest") !== "rest").length;
    const w: MemberWeek = {
      sessionsPlanned: planned,
      sessionsDone: facts.filter(trained).length,
      proteinDays: facts.filter((f) => proteinHit(f, mc.targets)).length,
      kcalDays: facts.filter((f) => kcalState(f, mc.targets) === "in").length,
      weighIns: facts.filter((f) => f.weighed).length,
      fullLogDays: facts.filter(allMeals).length,
    };
    by[uid] = { ...w, hits: hits(w) };
  }
  const spend = (await householdWeeks(c, addDays(week, 7), 1)).weeks[0]?.spend ?? 0;
  const damage = bossDamage(Object.values(by), spend, hh.budget);
  const view: BossView = {
    week_start: week,
    name: existing?.name ?? bossName(week),
    pct: damagePct(damage),
    damage,
    by_user: by,
    result: existing?.result ?? null,
    loot: (existing?.loot as { item?: string } | null)?.item ?? null,
    spend: Math.round(spend * 100) / 100,
    budget: hh.budget,
    days_left: Math.max(0, Math.round((new Date(`${end}T12:00:00Z`).getTime() - new Date(`${c.today}T12:00:00Z`).getTime()) / 864e5) + 1),
  };
  if (existing?.result) return { ...view, damage: existing.damage as BossDamage, pct: damagePct(existing.damage as BossDamage), by_user: existing.by_user as BossView["by_user"] };
  await db.from("bosses").upsert({ household_id: hh.id, week_start: week, name: view.name, damage, by_user: by }, { onConflict: "household_id,week_start" });
  return view;
}

/** Settles a week once (whoever wraps first, or the Sunday close): win/lose, rewards for each member, loot. */
export async function settleBoss(c: Ctx, week: string): Promise<BossView | null> {
  const v = await computeBoss(c, week);
  if (!v || v.result) return v;
  const hh = (await householdOf(c))!;
  const r = bossReward(v.pct);
  const loot = r.result === "win" ? LOOT[Math.floor(new Date(`${week}T12:00:00Z`).getTime() / (7 * 864e5)) % LOOT.length] : null;
  // Claim the settlement so two wraps at once don't both pay.
  const { data: claimed } = await c.db
    .from("bosses")
    .update({ result: r.result, settled_at: new Date().toISOString(), loot: loot ? { item: loot } : null, damage: v.damage, by_user: v.by_user })
    .eq("household_id", hh.id)
    .eq("week_start", week)
    .is("result", null)
    .select("id");
  if (!claimed?.length) return computeBoss(c, week);
  for (const uid of hh.members) {
    const mc = uid === c.userId ? c : await gameCtx(uid, c.db);
    await award(c.db, uid, { kind: "boss", refId: `boss:${week}`, date: mc.today, xp: r.xp, coins: r.coins, note: `${v.name}: ${r.result}` }, mc.table);
    if (loot) {
      const { data: st } = await c.db.from("game_state").select("avatar").eq("user_id", uid).maybeSingle();
      const av = (st?.avatar ?? {}) as { loot?: string[] };
      if (!av.loot?.includes(loot)) await c.db.from("game_state").update({ avatar: { ...av, loot: [...(av.loot ?? []), loot] } }).eq("user_id", uid);
    }
  }
  return { ...v, result: r.result, loot };
}

export async function bossFor(userId: string, week: string, settle = false) {
  const c = await gameCtx(userId, adminClient());
  return settle ? settleBoss(c, week) : computeBoss(c, week);
}
