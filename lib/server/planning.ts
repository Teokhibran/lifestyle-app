// Week plans, wraps and blueprint proposals, as the signed-in user (RLS on).
import { z } from "zod";
import { addDays, weekStart as weekOf } from "@/lib/dates";
import type { Entry } from "@/lib/entries";
import { normName } from "@/lib/exercise-match";
import { settingsPatch, type Household, type Settings } from "@/lib/settings";
import { groceryTotal, wrapStats, type WrapStats } from "@/lib/wrap";
import { SESSION_KINDS } from "@/lib/workout-schema";
import { getWeekSpend, updateSettings } from "./data";
import type { Session } from "./session";
import { loadProgram, weekWorkouts } from "./training";

type Db = Session["supabase"];

function fail(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Plans (Start week)
// ---------------------------------------------------------------------------

const str = z.string().trim().max(500);
const optNum = z.number().finite().nullable().optional();

export const planInput = z.object({
  stock_check: z
    .array(z.object({ item: str, bought: str.nullable().optional(), state: z.enum(["gone", "some", "untouched"]), left_text: str.nullable().optional() }))
    .max(60)
    .nullable()
    .optional(),
  training: z
    .array(
      z.object({
        day: z.enum(["sun", "mon", "tue", "wed", "thu", "fri", "sat"]),
        session: str,
        exercises: z.array(z.object({ name: str, target: str.nullable().optional() })).max(15).optional(),
      }),
    )
    .max(7)
    .default([]),
  cooking: z
    .array(
      z.object({
        name: str,
        portions: z.number().int().min(1).max(30).nullable().optional(),
        kcal_per: optNum,
        protein_per: optNum,
        cook_day: z.enum(["sun", "mon", "tue", "wed", "thu", "fri", "sat"]).nullable().optional(),
        uses_leftovers: str.nullable().optional(),
        ingredients: z.array(str).max(30).optional(),
        steps_md: z.string().max(6000).nullable().optional(),
      }),
    )
    .max(6)
    .default([]),
  groceries: z
    .array(
      z.object({
        item: str,
        amount: str.nullable().optional(),
        est_price: optNum,
        store: str.nullable().optional(),
        checked: z.boolean().default(false),
      }),
    )
    .max(60)
    .default([]),
  notes_md: z.string().max(4000).nullable().optional(),
});

export type PlanInput = z.infer<typeof planInput>;
export type Plan = PlanInput & { id: string; week_start: string; grocery_total: number | null; budget: number | null; updated_at: string };

export async function loadPlan(db: Db, userId: string, start: string): Promise<Plan | null> {
  const { data, error } = await db.from("plans").select("*").eq("user_id", userId).eq("week_start", start).maybeSingle();
  fail(error, "plan");
  return (data as Plan | null) ?? null;
}

export async function savePlan(db: Db, userId: string, start: string, input: PlanInput, household: Household) {
  const row = {
    user_id: userId,
    week_start: start,
    stock_check: input.stock_check ?? null,
    training: input.training,
    cooking: input.cooking,
    groceries: input.groceries.map((g) => ({ ...g, checked: false })),
    grocery_total: groceryTotal(input.groceries),
    budget: household.weekly_budget,
    notes_md: input.notes_md ?? null,
  };
  const { data, error } = await db.from("plans").upsert(row, { onConflict: "user_id,week_start" }).select("*").single();
  fail(error, "save plan");
  return data as Plan;
}

// ---------------------------------------------------------------------------
// Wrap
// ---------------------------------------------------------------------------

export type WrapContext = { stats: WrapStats; plan: Plan | null; workouts: string[] };

export async function wrapContext(db: Db, userId: string, start: string, settings: Settings, household: Household): Promise<WrapContext> {
  const end = addDays(start, 6);
  const [rows, prev, spend, workouts, plan] = await Promise.all([
    db.from("entries").select("*").eq("user_id", userId).gte("date", start).lte("date", end),
    db.from("entries").select("qty").eq("user_id", userId).eq("meal", "weight").gte("date", addDays(start, -7)).lte("date", addDays(start, -1)),
    getWeekSpend(db, start, settings),
    weekWorkouts(db, userId, start),
    loadPlan(db, userId, start),
  ]);
  fail(rows.error, "week rows");
  fail(prev.error, "prev weights");
  const planned = Object.values(settings.schedule ?? {}).filter((s) => s && s !== "rest").length;
  const stats = wrapStats({
    entries: (rows.data ?? []) as Entry[],
    prevWeights: (prev.data ?? []).map((r) => Number(r.qty)).filter((n) => Number.isFinite(n)),
    spend: spend.total,
    budget: household.weekly_budget,
    targets: { kcal: settings.kcal, protein_g: settings.protein_g },
    sessionsDone: workouts.filter((w) => w.status === "done").length,
    sessionsPlanned: settings.sessions_per_week ?? planned,
  });
  return {
    stats,
    plan,
    workouts: workouts.map((w) => `${w.date} ${w.session_type} ${w.status}${w.notes ? ` (${w.notes})` : ""}`),
  };
}

export const summaryInput = z.object({
  summary_md: z.string().trim().min(1).max(3000),
  change_next_week_md: z.string().trim().max(1000).nullable().optional(),
  leftovers_md: z.string().trim().max(1000).nullable().optional(),
});

export async function saveWeekSummary(db: Db, userId: string, start: string, stats: WrapStats, input: z.infer<typeof summaryInput>) {
  const row = {
    user_id: userId,
    week_start: start,
    avg_kcal: stats.avg_kcal,
    avg_protein: stats.avg_protein,
    target_kcal: stats.target_kcal,
    target_protein: stats.target_protein,
    spend: stats.spend,
    budget: stats.budget,
    avg_weight_kg: stats.avg_weight_kg,
    prev_avg_weight_kg: stats.prev_avg_weight_kg,
    weigh_ins: stats.weigh_ins,
    sessions_done: stats.sessions_done,
    sessions_planned: stats.sessions_planned,
    low_nutrients: stats.low_nutrients,
    summary_md: input.summary_md,
    change_next_week_md: input.change_next_week_md ?? null,
    leftovers_md: input.leftovers_md ?? null,
  };
  const { data, error } = await db.from("week_summaries").upsert(row, { onConflict: "user_id,week_start" }).select("*").single();
  fail(error, "save wrap");
  return data;
}

export type WeekSummary = { week_start: string; summary_md: string | null; change_next_week_md: string | null } & Record<string, unknown>;

export async function loadSummaries(db: Db, userId: string, limit = 12): Promise<WeekSummary[]> {
  const { data, error } = await db
    .from("week_summaries")
    .select("*")
    .eq("user_id", userId)
    .order("week_start", { ascending: false })
    .limit(limit);
  fail(error, "summaries");
  return (data ?? []) as WeekSummary[];
}

// ---------------------------------------------------------------------------
// Blueprint proposals
// ---------------------------------------------------------------------------

export const proposalExercise = z.object({
  session_type: z.enum(SESSION_KINDS),
  name: z.string().trim().min(1).max(100),
  sets: z.number().int().min(1).max(10).nullable().optional(),
  rep_min: z.number().int().min(1).max(100).nullable().optional(),
  rep_max: z.number().int().min(1).max(100).nullable().optional(),
  rep_note: z.string().trim().max(100).nullable().optional(),
  substitutions: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const proposalInput = z.object({
  settings_patch: z.record(z.string(), z.unknown()).default({}),
  exercises: z.array(proposalExercise).max(60).default([]),
  blueprint_sections: z
    .array(z.object({ key: z.string().trim().regex(/^[a-z_]+$/).max(40), title: z.string().trim().max(80).optional(), body_md: z.string().max(12000) }))
    .max(12)
    .default([]),
  summary_md: z.string().trim().min(1).max(4000),
});

export type Proposal = {
  id: string;
  status: "pending" | "approved" | "rejected";
  settings_patch: Record<string, unknown>;
  exercises: z.infer<typeof proposalExercise>[];
  blueprint_sections: Array<{ key: string; title?: string; body_md: string }>;
  summary_md: string;
  created_at: string;
};

/** Validates the settings part now, so a bad proposal fails while the model can still fix it. */
export async function saveProposal(db: Db, userId: string, input: z.infer<typeof proposalInput>): Promise<Proposal> {
  const patch = settingsPatch.safeParse(input.settings_patch);
  if (!patch.success) throw new Error(`settings_patch: ${patch.error.issues[0]?.path.join(".")} ${patch.error.issues[0]?.message}`);
  for (const e of input.exercises)
    if (e.rep_min != null && e.rep_max != null && e.rep_min > e.rep_max) throw new Error(`${e.name}: rep_min above rep_max`);
  // Only one pending proposal at a time: a new one replaces the old.
  await db.from("blueprint_proposals").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("user_id", userId).eq("status", "pending");
  const { data, error } = await db
    .from("blueprint_proposals")
    .insert({ user_id: userId, settings_patch: patch.data, exercises: input.exercises, blueprint_sections: input.blueprint_sections, summary_md: input.summary_md })
    .select("*")
    .single();
  fail(error, "save proposal");
  return data as Proposal;
}

export async function pendingProposal(db: Db, userId: string): Promise<Proposal | null> {
  const { data, error } = await db
    .from("blueprint_proposals")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  fail(error, "proposal");
  return (data as Proposal | null) ?? null;
}

/** Apply a pending proposal: settings, program (matched by session + name; missing lifts turned off), sections. */
export async function approveProposal(db: Db, userId: string, id: string) {
  const { data: p, error } = await db.from("blueprint_proposals").select("*").eq("id", id).eq("status", "pending").maybeSingle();
  fail(error, "proposal");
  if (!p) throw new Error("No pending proposal with that id");
  const proposal = p as Proposal;

  const patch = settingsPatch.parse(proposal.settings_patch);
  if (Object.keys(patch).length) await updateSettings(db, patch);

  if (proposal.exercises.length) {
    const program = await loadProgram(db, userId);
    const keep = new Set<string>();
    const pos: Record<string, number> = {};
    for (const e of proposal.exercises) {
      pos[e.session_type] = (pos[e.session_type] ?? 0) + 1;
      const fields = {
        session_type: e.session_type,
        position: pos[e.session_type],
        name: e.name,
        sets: e.sets ?? null,
        rep_min: e.rep_min ?? null,
        rep_max: e.rep_max ?? null,
        rep_note: e.rep_note ?? null,
        ...(e.substitutions ? { substitutions: e.substitutions } : {}),
        ...(e.notes !== undefined ? { notes: e.notes } : {}),
        active: true,
      };
      const match = program.find((x) => x.session_type === e.session_type && normName(x.name) === normName(e.name) && !keep.has(x.id));
      if (match) {
        keep.add(match.id);
        const u = await db.from("exercises").update(fields).eq("id", match.id);
        fail(u.error, "update exercise");
      } else {
        const ins = await db.from("exercises").insert({ ...fields, user_id: userId }).select("id").single();
        fail(ins.error, "add exercise");
        if (ins.data) keep.add(ins.data.id);
      }
    }
    // Not deleted (their numbers and history stay): just taken out of the program.
    const off = program.filter((x) => x.active && !keep.has(x.id)).map((x) => x.id);
    if (off.length) {
      const u = await db.from("exercises").update({ active: false }).in("id", off);
      fail(u.error, "retire exercises");
    }
  }

  for (const s of proposal.blueprint_sections) {
    const up = await db
      .from("blueprint_sections")
      .upsert({ user_id: userId, key: s.key, title: s.title ?? s.key.replace(/_/g, " "), body_md: s.body_md }, { onConflict: "user_id,key" });
    fail(up.error, "update section");
  }

  const done = await db.from("blueprint_proposals").update({ status: "approved", decided_at: new Date().toISOString() }).eq("id", id);
  fail(done.error, "approve");
}

export async function rejectProposal(db: Db, id: string) {
  const { data, error } = await db
    .from("blueprint_proposals")
    .update({ status: "rejected", decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  fail(error, "reject");
  if (!data) throw new Error("No pending proposal with that id");
}

/** The week Start week plans: the coming week on Saturday (he plans then), otherwise this week. */
export function planningWeek(today: string): string {
  const start = weekOf(today);
  return addDays(start, 6) === today ? addDays(start, 7) : start;
}

/** Last n weeks before `start` (oldest first): weight average, weigh-ins, sessions done, food spend. */
export async function recentWeeks(db: Db, userId: string, start: string, settings: Settings, n = 4) {
  const from = addDays(start, -7 * n);
  const [w, s] = await Promise.all([
    db.from("entries").select("date, qty").eq("user_id", userId).eq("meal", "weight").gte("date", from).lt("date", start),
    db.from("workouts").select("date, status").eq("user_id", userId).eq("status", "done").gte("date", from).lt("date", start),
  ]);
  fail(w.error, "weights");
  fail(s.error, "workouts");
  const out = [];
  for (let i = n; i >= 1; i--) {
    const ws = addDays(start, -7 * i);
    const we = addDays(ws, 6);
    const kg = (w.data ?? []).filter((r) => r.date >= ws && r.date <= we && r.qty != null).map((r) => Number(r.qty));
    const spend = await getWeekSpend(db, ws, settings);
    out.push({
      week_start: ws,
      avg_weight_kg: kg.length ? Math.round((kg.reduce((a, b) => a + b, 0) / kg.length) * 10) / 10 : null,
      weigh_ins: kg.length,
      sessions: (s.data ?? []).filter((r) => r.date >= ws && r.date <= we).length,
      spend: spend.total,
    });
  }
  return out;
}
