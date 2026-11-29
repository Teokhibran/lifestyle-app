// Game engine (docs/10): awards after data writes, daily quests, the nightly day close, stats and
// achievements. Server only. Writes go through the service role (people can only read game tables).
import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { addDays, todayIn, weekdayKey, weekStart } from "@/lib/dates";
import type { Entry } from "@/lib/entries";
import { dayTotals, isFoodRow, toBase } from "@/lib/totals";
import { isUnlocked, type AchievementRule, type Counts } from "./achievements";
import { isPR, topSet, type Top } from "./lifts";
import { habitDone, isDue, type Habit } from "./habits";
import { award, type Admin, type LevelInfo, type Paid } from "./award";
import { allMeals, fiberHit, kcalState, proteinHit, reportLine, streakResults, trained, type DayFacts, type Targets } from "./day";
import { pickQuests, questProgress, type QuestKey } from "./quests";
import { computeStats } from "./stats";
import { addWeeklyShield, nextStreak, streakFromHistory, type DayResult, type Streak } from "./streaks";
import { xpTable, type XpTable } from "./xp";

export type GameSettings = {
  user_id: string;
  timezone: string;
  currency: string;
  rates: Record<string, number>;
  kcal: number | null;
  protein_g: number | null;
  fiber_g: number | null;
  schedule: Record<string, string | undefined> | null;
  reminders: { weigh_in?: { day?: string } } | null;
  max_loss_kg_week: number | null;
  start_weight_kg: number | null;
  goal_weight_kg: number | null;
};
export type Ctx = { db: Admin; userId: string; s: GameSettings; table: XpTable; today: string; targets: Targets };
export type QuestView = { key: QuestKey | `habit:${string}`; title: string; progress: number; done: boolean; xp: number; habitId?: string; checkType?: string; target?: number | null };
export type GameDelta = { xp: number; coins: number; paid: Paid[]; quests: QuestView[]; level: LevelInfo | null };

const SETTINGS_COLS =
  "user_id, timezone, currency, rates, kcal, protein_g, fiber_g, schedule, reminders, max_loss_kg_week, start_weight_kg, goal_weight_kg";
const STREAK_KINDS = ["log", "protein", "training"] as const;

export async function gameCtx(userId: string, db: Admin = adminClient()): Promise<Ctx> {
  const [{ data: s, error }, { data: cfg }] = await Promise.all([
    db.from("settings").select(SETTINGS_COLS).eq("user_id", userId).single(),
    db.from("game_config").select("xp_table").eq("user_id", userId).maybeSingle(),
  ]);
  if (error || !s) throw new Error(`game settings: ${error?.message ?? "missing"}`);
  const gs = s as GameSettings;
  return {
    db,
    userId,
    s: gs,
    table: xpTable(cfg?.xp_table as Record<string, number> | null),
    today: todayIn(gs.timezone),
    targets: { kcal: gs.kcal, protein_g: gs.protein_g, fiber_g: gs.fiber_g },
  };
}

// ---------------------------------------------------------------------------
// Facts
// ---------------------------------------------------------------------------

type FoodRow = Pick<Entry, "date" | "meal" | "kcal" | "protein_g" | "fiber_g" | "cost" | "currency" | "source"> & Record<string, unknown>;

function factsFrom(c: Ctx, date: string, rows: FoodRow[], workouts: Array<{ date: string; status: string; session_type: string }>): DayFacts {
  const day = rows.filter((r) => r.date === date);
  const food = day.filter((r) => isFoodRow(r));
  const t = dayTotals(food as never, { base: c.s.currency, rates: c.s.rates ?? {} });
  return {
    date,
    kcal: food.length ? t.kcal : null,
    protein: food.length ? t.protein_g : null,
    fiber: food.length ? t.fiber_g : null,
    meals: [...new Set(food.map((r) => r.meal as string))],
    weighed: day.some((r) => r.meal === "weight"),
    planned: c.s.schedule?.[weekdayKey(date)] ?? "rest",
    workouts: workouts.filter((w) => w.date === date).map((w) => ({ status: w.status, session_type: w.session_type })),
  };
}

/** Facts for every day in [from, to]. */
export async function rangeFacts(c: Ctx, from: string, to: string): Promise<DayFacts[]> {
  const [e, w] = await Promise.all([
    c.db
      .from("entries")
      .select("date, meal, kcal, protein_g, fiber_g, cost, currency, source")
      .eq("user_id", c.userId)
      .gte("date", from)
      .lte("date", to),
    c.db.from("workouts").select("date, status, session_type").eq("user_id", c.userId).gte("date", from).lte("date", to),
  ]);
  const rows = (e.data ?? []) as FoodRow[];
  const out: DayFacts[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(factsFrom(c, d, rows, (w.data ?? []) as never));
  return out;
}

export const dayFacts = async (c: Ctx, date: string) => (await rangeFacts(c, date, date))[0];

// ---------------------------------------------------------------------------
// State, quests
// ---------------------------------------------------------------------------

/** Creates the game row on first use: level 1, no back-dated XP; streaks start from existing rows. */
export async function ensureState(c: Ctx) {
  const { data } = await c.db.from("game_state").select("*").eq("user_id", c.userId).maybeSingle();
  if (data) return data;
  const yesterday = addDays(c.today, -1);
  const { data: created, error } = await c.db
    .from("game_state")
    .upsert({ user_id: c.userId, last_closed_date: yesterday }, { onConflict: "user_id", ignoreDuplicates: true })
    .select("*");
  if (error) throw new Error(`game_state: ${error.message}`);
  if (!created?.length) return (await c.db.from("game_state").select("*").eq("user_id", c.userId).single()).data;
  const history = await rangeFacts(c, addDays(c.today, -60), yesterday);
  const rows = STREAK_KINDS.map((kind) => {
    const r = streakFromHistory(history.map((f) => streakResults(f, c.targets)[kind]));
    return { user_id: c.userId, kind, current: r.current, best: r.best, shields: 0, last_date: yesterday };
  });
  await c.db.from("streaks").upsert(rows, { onConflict: "user_id,kind", ignoreDuplicates: true });
  return created[0];
}

async function weekCounts(c: Ctx, date: string) {
  const start = weekStart(date);
  if (start === date) return { protein: 0, kcal: 0 };
  const days = await rangeFacts(c, start, addDays(date, -1));
  return {
    protein: days.filter((f) => proteinHit(f, c.targets)).length,
    kcal: days.filter((f) => kcalState(f, c.targets) === "in").length,
  };
}

/** Today's three quests (created on first look of the day), with progress from the data. */
export async function syncQuests(c: Ctx, date: string, facts?: DayFacts): Promise<{ quests: QuestView[]; paid: Paid[] }> {
  const f = facts ?? (await dayFacts(c, date));
  let { data: rows } = await c.db.from("quests").select("*").eq("user_id", c.userId).eq("date", date).order("position");
  if (!rows?.length) {
    const wk = await weekCounts(c, date);
    const defs = pickQuests({
      facts: f,
      targets: c.targets,
      weighDay: c.s.reminders?.weigh_in?.day === weekdayKey(date),
      weekProteinDays: wk.protein,
      weekKcalDays: wk.kcal,
      xp: c.table,
    });
    await c.db.from("quests").upsert(
      defs.map((q, i) => ({ user_id: c.userId, date, key: q.key, title: q.title, target: q.target, xp: q.xp, position: i })),
      { onConflict: "user_id,date,key", ignoreDuplicates: true },
    );
    rows = (await c.db.from("quests").select("*").eq("user_id", c.userId).eq("date", date).order("position")).data ?? [];
  }
  const paid: Paid[] = [];
  const views: QuestView[] = [];
  for (const q of rows ?? []) {
    const progress = questProgress(q.key as QuestKey, f, c.targets);
    const done = progress >= 1;
    if (Number(q.progress) !== progress || !!q.done_at !== done) {
      await c.db
        .from("quests")
        .update({ progress, done_at: done ? (q.done_at ?? new Date().toISOString()) : null })
        .eq("id", q.id);
    }
    views.push({ key: q.key as QuestKey, title: q.title, progress, done, xp: q.xp });
  }
  // All three done → chest (+50 XP, +10 coins), once per day.
  if (views.length >= 3 && views.every((v) => v.done)) {
    const p = await award(c.db, c.userId, { kind: "chest", refId: "day", date, refTable: "quests" }, c.table);
    if (p) paid.push(p);
  }
  // Custom habits due today show as extra quests (they don't count toward the chest).
  views.push(...(await habitQuests(c, date)));
  return { quests: views, paid };
}

async function habitWeek(c: Ctx, date: string) {
  const [{ data: habits }, { data: logs }] = await Promise.all([
    c.db.from("habits").select("*").eq("user_id", c.userId).eq("active", true).order("created_at"),
    c.db.from("habit_logs").select("habit_id, date, value").eq("user_id", c.userId).gte("date", weekStart(date)).lte("date", addDays(weekStart(date), 6)),
  ]);
  return { habits: (habits ?? []) as Habit[], logs: logs ?? [] };
}

export async function habitQuests(c: Ctx, date: string): Promise<QuestView[]> {
  const { habits, logs } = await habitWeek(c, date);
  return habits.flatMap((h) => {
    const before = logs.filter((l) => l.habit_id === h.id && l.date < date).length;
    const today = logs.find((l) => l.habit_id === h.id && l.date === date);
    if (!isDue(h, date, before) && !today) return [];
    const done = habitDone(h, today?.value, !!today);
    const progress = done ? 1 : h.check_type === "number" && h.target_number ? Math.min(0.99, (today?.value ?? 0) / h.target_number) : 0;
    return [{ key: `habit:${h.id}` as const, title: h.name, progress, done, xp: h.xp, habitId: h.id, checkType: h.check_type, target: h.target_number }];
  });
}

/** Habit streaks at the day close: due and done = hit, due and not done = miss, not due = neutral. */
async function closeHabits(c: Ctx, date: string) {
  const { habits, logs } = await habitWeek(c, date);
  for (const h of habits) {
    const before = logs.filter((l) => l.habit_id === h.id && l.date < date).length;
    const today = logs.find((l) => l.habit_id === h.id && l.date === date);
    const result: DayResult = !isDue(h, date, before) ? (today ? "hit" : "skip") : habitDone(h, today?.value, !!today) ? "hit" : "miss";
    const kind = `habit:${h.id}`;
    const { data: prev } = await c.db.from("streaks").select("*").eq("user_id", c.userId).eq("kind", kind).maybeSingle();
    const p = (prev ?? { current: 0, best: 0, shields: 0, last_date: null }) as Streak;
    if (p.last_date && p.last_date >= date) continue;
    const n = nextStreak(p, result, date);
    await c.db.from("streaks").upsert({ user_id: c.userId, kind, current: n.current, best: n.best, shields: n.shields, last_date: date }, { onConflict: "user_id,kind" });
  }
}

// ---------------------------------------------------------------------------
// After a write
// ---------------------------------------------------------------------------

function sum(paid: Paid[], quests: QuestView[], levels: Array<LevelInfo | undefined>): GameDelta {
  const lv = levels.filter(Boolean) as LevelInfo[];
  return {
    xp: paid.reduce((a, p) => a + p.xp, 0),
    coins: paid.reduce((a, p) => a + p.coins, 0),
    paid: paid.filter((p) => p.xp || p.coins || p.note?.startsWith("PR:")),
    quests,
    level: lv.length ? { ...lv[lv.length - 1], levelUp: lv.some((l) => l.levelUp) } : null,
  };
}

/** Pays for what was just logged (meals, weigh-in, receipt, workout), then ticks quests. Never throws. */
export async function afterWrite(userId: string, w: { entryIds?: string[]; workoutId?: string | null; extra?: Array<Parameters<typeof award>[2]> }): Promise<GameDelta | null> {
  try {
    const c = await gameCtx(userId);
    await ensureState(c);
    const paid: Array<Paid & { level?: LevelInfo }> = [];
    const pay = async (a: Parameters<typeof award>[2]) => {
      const p = await award(c.db, userId, a, c.table);
      if (p) paid.push(p);
    };
    const dates = new Set<string>();
    if (w.entryIds?.length) {
      const { data } = await c.db.from("entries").select("id, date, meal").eq("user_id", userId).in("id", w.entryIds);
      for (const e of data ?? []) {
        if (e.date > c.today) continue; // planned future rows don't pay yet
        if (["breakfast", "lunch", "dinner", "snack"].includes(e.meal)) {
          await pay({ kind: "meal", refId: e.id, date: e.date, refTable: "entries" });
          dates.add(e.date);
        } else if (e.meal === "weight") await pay({ kind: "weigh_in", refId: "day", date: e.date, refTable: "entries" });
        else if (e.meal === "grocery") await pay({ kind: "receipt", refId: "day", date: e.date, refTable: "entries" });
      }
    }
    if (w.workoutId) {
      const { data: wo } = await c.db.from("workouts").select("id, date, status").eq("user_id", userId).eq("id", w.workoutId).maybeSingle();
      if (wo?.status === "done" && wo.date <= c.today) {
        await pay({ kind: "workout", refId: "day", date: wo.date, refTable: "workouts" });
        for (const a of await liftAwards(c, wo.id, wo.date)) await pay(a);
        dates.add(wo.date);
      }
    }
    for (const a of w.extra ?? []) await pay(a);
    // Protein and fiber pay the moment they're reached; calories wait for the day close (range can still be left).
    for (const d of dates) {
      const f = await dayFacts(c, d);
      if (proteinHit(f, c.targets)) await pay({ kind: "protein", refId: "day", date: d });
      if (fiberHit(f, c.targets)) await pay({ kind: "fiber", refId: "day", date: d });
    }
    const q = await syncQuests(c, c.today);
    paid.push(...q.paid);
    await checkAchievements(c).then((a) => paid.push(...a));
    return sum(paid, q.quests, paid.map((p) => p.level));
  } catch (e) {
    console.error("game afterWrite", e);
    return null;
  }
}

/** PRs (beat every earlier session of the same lift and version) and progressions earned in a workout. */
async function liftAwards(c: Ctx, workoutId: string, date: string): Promise<Array<Parameters<typeof award>[2]>> {
  type S = { exercise_id: string | null; exercise_name: string; weight: number | null; reps: number | null; is_warmup: boolean; workout_id: string; workouts: { date: string; status: string } };
  const { data: mine } = await c.db.from("workout_sets").select("exercise_id, exercise_name, weight, reps, is_warmup").eq("workout_id", workoutId).eq("user_id", c.userId);
  const ids = [...new Set((mine ?? []).map((m) => m.exercise_id).filter(Boolean))] as string[];
  if (!ids.length) return [];
  const [{ data: past }, { data: exs }, { data: targets }] = await Promise.all([
    c.db
      .from("workout_sets")
      .select("exercise_id, exercise_name, weight, reps, is_warmup, workout_id, workouts!inner(date, status)")
      .eq("user_id", c.userId)
      .in("exercise_id", ids)
      .eq("workouts.status", "done")
      .neq("workout_id", workoutId),
    c.db.from("exercises").select("id, name, assisted").in("id", ids),
    c.db.from("exercise_targets").select("exercise_id, best_weight, next_weight").eq("workout_id", workoutId),
  ]);
  const ex = new Map((exs ?? []).map((e) => [e.id, e]));
  const out: Array<Parameters<typeof award>[2]> = [];
  const groups = new Map<string, typeof mine>();
  for (const m of mine ?? []) if (m.exercise_id) groups.set(`${m.exercise_id}|${m.exercise_name.toLowerCase()}`, [...(groups.get(`${m.exercise_id}|${m.exercise_name.toLowerCase()}`) ?? []), m]);
  for (const [key, sets] of groups) {
    const [id, version] = key.split("|");
    const assisted = !!ex.get(id)?.assisted;
    const cur = topSet(sets ?? [], assisted);
    const byWorkout = new Map<string, S[]>();
    for (const p of (past ?? []) as unknown as S[]) {
      if (p.exercise_id !== id || p.exercise_name.toLowerCase() !== version || p.workouts.date > date) continue;
      byWorkout.set(p.workout_id, [...(byWorkout.get(p.workout_id) ?? []), p]);
    }
    const prev = [...byWorkout.values()].map((ss) => topSet(ss, assisted)).filter(Boolean) as Top[];
    if (cur && isPR(prev, cur, assisted))
      out.push({ kind: "pr", refId: id, date, refTable: "exercises", note: `PR: ${sets![0].exercise_name} ${cur.weight} x ${cur.reps}` });
  }
  for (const t of targets ?? []) {
    if (t.best_weight == null || t.next_weight == null) continue;
    const up = ex.get(t.exercise_id)?.assisted ? t.next_weight < t.best_weight : t.next_weight > t.best_weight;
    if (up) out.push({ kind: "progression", refId: t.exercise_id, date, refTable: "exercises", note: `Progression: ${ex.get(t.exercise_id)?.name ?? "lift"}` });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Day close
// ---------------------------------------------------------------------------

/** Closes every finished day since the last close (at most 7). Safe to run twice at once. */
export async function catchUp(userId: string, c?: Ctx): Promise<number> {
  const ctx = c ?? (await gameCtx(userId));
  const st = await ensureState(ctx);
  const yesterday = addDays(ctx.today, -1);
  let from = st?.last_closed_date ? addDays(st.last_closed_date, 1) : yesterday;
  if (from < addDays(yesterday, -6)) from = addDays(yesterday, -6);
  let n = 0;
  for (let d = from; d <= yesterday; d = addDays(d, 1)) if (await closeDay(ctx, d)) n++;
  return n;
}

export async function closeDay(c: Ctx, date: string): Promise<boolean> {
  // Claim the day: only one runner (cron or a phone opening Home) gets to close it.
  const { data: claimed } = await c.db
    .from("game_state")
    .update({ last_closed_date: date })
    .eq("user_id", c.userId)
    .or(`last_closed_date.is.null,last_closed_date.lt.${date}`)
    .select("id");
  if (!claimed?.length) return false;

  const f = await dayFacts(c, date);
  const pay = (kind: string, refId = "day", extra: Partial<Parameters<typeof award>[2]> = {}) =>
    award(c.db, c.userId, { kind, refId, date, ...extra }, c.table);

  if (kcalState(f, c.targets) === "in") await pay("kcal_range");
  if (allMeals(f)) await pay("day_closed");
  if (proteinHit(f, c.targets)) await pay("protein");
  if (fiberHit(f, c.targets)) await pay("fiber");

  // Streaks.
  const results = streakResults(f, c.targets);
  const { data: rows } = await c.db.from("streaks").select("*").eq("user_id", c.userId);
  const byKind = new Map((rows ?? []).map((r) => [r.kind as string, r as Streak & { kind: string }]));
  const isSaturday = weekdayKey(date) === "sat";
  const fullWeek = isSaturday ? (await rangeFacts(c, weekStart(date), date)).every(allMeals) : false;
  const milestones: string[] = [];
  for (const kind of STREAK_KINDS) {
    const prev = byKind.get(kind) ?? { current: 0, best: 0, shields: 0, last_date: null };
    if (prev.last_date && prev.last_date >= date) continue;
    const step = nextStreak(prev, results[kind] as DayResult, date);
    if (step.milestone) milestones.push(`${step.milestone}-day ${kind} streak`);
    const next: Streak = addWeeklyShield(step, fullWeek);
    await c.db
      .from("streaks")
      .upsert({ user_id: c.userId, kind, current: next.current, best: next.best, shields: next.shields, last_date: date }, { onConflict: "user_id,kind" });
  }

  // Quests: final progress.
  const q = await syncQuests(c, date, f);

  // Day report.
  const { data: ev } = await c.db.from("xp_events").select("xp").eq("user_id", c.userId).eq("date", date);
  const xp = (ev ?? []).reduce((s, r) => s + (r.xp as number), 0);
  let line = reportLine(f, c.targets);
  if (milestones.length) line += ` ${milestones[0]}!`;
  await c.db.from("day_reports").upsert(
    {
      user_id: c.userId,
      date,
      xp,
      quests_done: q.quests.filter((x) => x.done).length,
      rings: { kcal: f.kcal, protein: f.protein, kcal_target: c.targets.kcal, protein_target: c.targets.protein_g, trained: results.training === "hit", planned: f.planned },
      line,
    },
    { onConflict: "user_id,date", ignoreDuplicates: true },
  );

  await closeHabits(c, date).catch((e) => console.error("game habits", e));
  // Boss: refresh the household's damage; after Saturday the week settles if nobody wrapped it.
  await import("./boss-server")
    .then(async (b) => (weekdayKey(date) === "sat" ? b.settleBoss(c, weekStart(date)) : b.computeBoss(c, weekStart(date))))
    .catch((e) => console.error("game boss", e));
  await recomputeStats(c, date).catch((e) => console.error("game stats", e));
  await checkAchievements(c).catch((e) => console.error("game achievements", e));
  return true;
}

// ---------------------------------------------------------------------------
// Stats and achievements
// ---------------------------------------------------------------------------

export async function householdOf(c: Ctx): Promise<{ id: string; budget: number | null; members: string[] } | null> {
  const { data: m } = await c.db.from("household_members").select("household_id").eq("user_id", c.userId).maybeSingle();
  if (!m) return null;
  const [{ data: hh }, { data: members }] = await Promise.all([
    c.db.from("households").select("id, weekly_budget").eq("id", m.household_id).single(),
    c.db.from("household_members").select("user_id").eq("household_id", m.household_id),
  ]);
  return hh ? { id: hh.id, budget: hh.weekly_budget, members: (members ?? []).map((x) => x.user_id) } : null;
}

/** Household food spend per week (groceries + everyone's food bought out), for the last n weeks before `start`. */
export async function householdWeeks(c: Ctx, beforeStart: string, n: number) {
  const hh = await householdOf(c);
  if (!hh) return { budget: null as number | null, weeks: [] as Array<{ start: string; spend: number }> };
  const from = addDays(beforeStart, -7 * n);
  const to = addDays(beforeStart, -1);
  const [g, o] = await Promise.all([
    c.db.from("entries").select("date, cost, currency").eq("household_id", hh.id).eq("meal", "grocery").gte("date", from).lte("date", to),
    c.db.from("entries").select("date, cost, currency, meal").in("user_id", hh.members).eq("source", "out").gte("date", from).lte("date", to),
  ]);
  const rows = [...(g.data ?? []), ...(o.data ?? []).filter((r) => isFoodRow(r as never))];
  const weeks = Array.from({ length: n }, (_, i) => ({ start: addDays(from, 7 * i), spend: 0 }));
  for (const r of rows) {
    const v = toBase(r.cost as number | null, r.currency as string | null, c.s.currency, c.s.rates ?? {});
    const w = weeks.find((x) => r.date >= x.start && r.date <= addDays(x.start, 6));
    if (w && v != null) w.spend += v;
  }
  return { budget: hh.budget, weeks };
}

async function liftData(c: Ctx) {
  const { data } = await c.db
    .from("workout_sets")
    .select("exercise_id, exercise_name, weight, unit, reps, is_warmup, workouts!inner(date, status), exercises(assisted)")
    .eq("user_id", c.userId)
    .eq("workouts.status", "done")
    .eq("is_warmup", false);
  type Row = { exercise_id: string | null; exercise_name: string; weight: number | null; unit: string | null; reps: number | null; workouts: { date: string }; exercises: { assisted: boolean } | null };
  const rows = (data ?? []) as unknown as Row[];
  const lb = (r: Row) => (r.weight == null ? null : r.unit === "kg" ? r.weight / 0.45359237 : r.weight);
  const byEx = new Map<string, Map<string, number>>();
  const assisted = new Map<string, boolean>();
  for (const r of rows) {
    if (!r.exercise_id || r.reps == null || r.reps < 1) continue;
    const w = lb(r);
    if (w == null) continue;
    assisted.set(r.exercise_id, !!r.exercises?.assisted);
    const m = byEx.get(r.exercise_id) ?? new Map<string, number>();
    const prev = m.get(r.workouts.date);
    const better = r.exercises?.assisted ? prev == null || w < prev : prev == null || w > prev;
    if (better) m.set(r.workouts.date, w);
    byEx.set(r.exercise_id, m);
  }
  const gains: number[] = [];
  for (const [id, m] of byEx) {
    const dates = [...m.keys()].sort();
    if (dates.length < 2) continue;
    const first = m.get(dates[0])!;
    const last = m.get(dates[dates.length - 1])!;
    if (!first || !last) continue;
    gains.push(assisted.get(id) ? first / last - 1 : last / first - 1);
  }
  const bench = Math.max(0, ...rows.filter((r) => /bench/i.test(r.exercise_name) && (r.reps ?? 0) >= 1).map((r) => lb(r) ?? 0));
  const pullup = rows.some(
    (r) => /(pull|chin)[\s-]?up/i.test(r.exercise_name) && !/assist/i.test(r.exercise_name) && !r.exercises?.assisted && (r.reps ?? 0) >= 1 && !r.weight,
  );
  return { gains, bench, pullup };
}

async function recomputeStats(c: Ctx, date: string) {
  const from = addDays(date, -27);
  const [days, lifts, hhw, cardio] = await Promise.all([
    rangeFacts(c, from, date),
    liftData(c),
    householdWeeks(c, weekStart(date), 4),
    c.db.from("workouts").select("id", { count: "exact", head: true }).eq("user_id", c.userId).eq("status", "done").eq("session_type", "cardio").gte("date", from),
  ]);
  const { data: food } = await c.db.from("entries").select("meal, source").eq("user_id", c.userId).gte("date", from).lte("date", date);
  const foodRows = (food ?? []).filter((r) => isFoodRow(r as never));
  const weeks = new Set(days.filter((d) => d.weighed).map((d) => weekStart(d.date)));
  const cooked = await safeCount(c.db.from("xp_events").select("id", { count: "exact", head: true }).eq("user_id", c.userId).eq("kind", "cook").gte("date", from));
  const stats = computeStats({
    days: days.map((d) => ({ logged: d.meals.length > 0, inRange: kcalState(d, c.targets) === "in", proteinHit: proteinHit(d, c.targets), allMeals: allMeals(d) })),
    weighInWeeks: weeks.size,
    liftGains: lifts.gains,
    cardioSessions: cardio.count ?? 0,
    avgSteps: null,
    homeRows: foodRows.filter((r) => r.source === "home").length,
    foodRows: foodRows.length,
    recipesCooked: cooked,
    budgetWeeksUnder: hhw.budget == null ? 0 : hhw.weeks.filter((w) => w.spend > 0 && w.spend <= hhw.budget!).length,
  });
  await c.db.from("game_state").update({ stats, stats_updated_at: new Date().toISOString() }).eq("user_id", c.userId);
}

async function safeCount(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  try {
    const r = await q;
    return r.error ? 0 : (r.count ?? 0);
  } catch {
    return 0;
  }
}

/** Weight badges count from the weekly average when the game started (no back-dated rewards, docs/10). */
async function weightCounts(c: Ctx) {
  const [{ data }, { data: st }] = await Promise.all([
    c.db.from("entries").select("date, qty").eq("user_id", c.userId).eq("meal", "weight").not("qty", "is", null).order("date"),
    c.db.from("game_state").select("created_at").eq("user_id", c.userId).maybeSingle(),
  ]);
  const byWeek = new Map<string, number[]>();
  for (const r of data ?? []) {
    const k = weekStart(r.date);
    byWeek.set(k, [...(byWeek.get(k) ?? []), Number(r.qty)]);
  }
  const weeks = [...byWeek.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([w, v]) => ({ w, avg: v.reduce((a, b) => a + b, 0) / v.length }));
  if (!weeks.length) return { drop: null, lastDrop: null, atGoal: false };
  const gameWeek = weekStart(todayIn(c.s.timezone, st?.created_at ? new Date(st.created_at) : new Date()));
  const base = [...weeks].reverse().find((x) => x.w <= gameWeek) ?? weeks[0];
  const latest = weeks[weeks.length - 1];
  return {
    drop: latest.w > base.w ? base.avg - latest.avg : 0,
    lastDrop: weeks.length > 1 ? weeks[weeks.length - 2].avg - latest.avg : null,
    atGoal: latest.w > base.w && c.s.goal_weight_kg != null && latest.avg <= c.s.goal_weight_kg,
  };
}

/** Finished weeks (last 12) where every planned legs/lower day had a done session. */
async function legWeeks(c: Ctx): Promise<number> {
  const thisWeek = weekStart(c.today);
  const facts = await rangeFacts(c, addDays(thisWeek, -84), addDays(thisWeek, -1));
  let n = 0;
  for (let w = 0; w < 12; w++) {
    const days = facts.slice(w * 7, w * 7 + 7).filter((f) => f.planned === "legs" || f.planned === "lower");
    if (days.length && days.every(trained)) n++;
  }
  return n;
}

/** Unlocks what the counts allow; each unlock pays the badge's XP and coins once. */
export async function checkAchievements(c: Ctx): Promise<Paid[]> {
  const [{ data: all }, { data: mine }] = await Promise.all([
    c.db.from("achievements").select("*").order("position"),
    c.db.from("user_achievements").select("achievement_key").eq("user_id", c.userId),
  ]);
  const have = new Set((mine ?? []).map((m) => m.achievement_key));
  const open = (all ?? []).filter((a) => !have.has(a.key));
  if (!open.length) return [];
  const ev = (kind: string) => safeCount(c.db.from("xp_events").select("id", { count: "exact", head: true }).eq("user_id", c.userId).eq("kind", kind).gt("xp", -1));
  const hh = await householdOf(c);
  const [meals, proteinDays, prs, streaks, lifts, weight, recipesSaved, videoRecipe, cooked, hhw, bosses] = await Promise.all([
    ev("meal"),
    ev("protein"),
    ev("pr"),
    c.db.from("streaks").select("kind, best").eq("user_id", c.userId),
    liftData(c),
    weightCounts(c),
    safeCount(c.db.from("recipes").select("id", { count: "exact", head: true }).eq("added_by", c.userId).neq("source_type", "seed")),
    safeCount(c.db.from("recipes").select("id", { count: "exact", head: true }).eq("added_by", c.userId).in("source_type", ["youtube", "tiktok", "instagram", "video"])),
    ev("cook"),
    householdWeeks(c, weekStart(c.today), 12),
    hh ? safeCount(c.db.from("bosses").select("id", { count: "exact", head: true }).eq("household_id", hh.id).eq("result", "win")) : Promise.resolve(0),
  ]);
  const counts: Counts = {
    meals,
    bestStreak: Object.fromEntries((streaks.data ?? []).map((s) => [s.kind, s.best])),
    proteinDays,
    prs,
    maxLiftLb: { bench: lifts.bench },
    unassistedPullup: lifts.pullup,
    weightDropKg: weight.drop,
    lastWeekDropKg: weight.lastDrop,
    maxLossKgWeek: c.s.max_loss_kg_week ?? 0.7,
    atGoal: weight.atGoal,
    recipesSaved,
    videoRecipe: videoRecipe > 0,
    cooked,
    budgetWeeks: hhw.budget == null ? 0 : hhw.weeks.filter((w) => w.spend > 0 && w.spend <= hhw.budget!).length,
    bosses,
    legWeeks: open.some((a) => a.key === "leg_day_survivor") ? await legWeeks(c) : 0,
    cities: 0,
  };
  const paid: Paid[] = [];
  for (const a of open) {
    if (!isUnlocked(a.rule as AchievementRule, counts)) continue;
    const { data: ins } = await c.db
      .from("user_achievements")
      .upsert({ user_id: c.userId, achievement_key: a.key }, { onConflict: "user_id,achievement_key", ignoreDuplicates: true })
      .select("id");
    if (!ins?.length) continue;
    const p = await award(c.db, c.userId, { kind: "achievement", refId: a.key, date: c.today, xp: a.xp, coins: a.coins, note: a.title }, c.table);
    if (p) paid.push({ ...p, note: `Badge: ${a.title}` });
  }
  return paid;
}
