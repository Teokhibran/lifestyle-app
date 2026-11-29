// Runs Claude's tool calls against the database, as the signed-in user (RLS on).
import { fillBoard, pantryFromStock } from "@/lib/plan/server";
import { bossFor } from "@/lib/game/boss-server";
import { z } from "zod";
import { addDays, groceryDate, isIsoDate, shortDate, weekStart } from "@/lib/dates";
import { NUTRIENT_KEYS, type Entry } from "@/lib/entries";
import { entryPatch, normalizeSource } from "@/lib/entry-schema";
import { slugify } from "@/lib/food-schema";
import { money } from "@/lib/format";
import { setsText, type SetLog } from "@/lib/progression";
import { logWorkout } from "@/lib/server/training";
import { workoutInput } from "@/lib/workout-schema";
import { planInput, proposalInput, savePlan, saveProposal, saveWeekSummary, summaryInput, type WrapContext } from "@/lib/server/planning";
import type { ChatMode } from "./tools";
import { getWeekSpend, nextSeq } from "@/lib/server/data";
import type { Session } from "@/lib/server/session";
import { dayTotals, weekWeightAvg } from "@/lib/totals";
import type { ChatContext } from "./context";

type Db = Session["supabase"];

export type ToolRun = {
  db: Db;
  ctx: ChatContext;
  messageId: string | null;
  /** ids of rows this message created or changed, for the Log screen */
  touched: Set<string>;
  /** set when this message logged a workout */
  workoutId?: string | null;
  /** planning modes: which mode and week, and what got saved */
  mode?: ChatMode;
  modeWeek?: string;
  wrap?: WrapContext | null;
  saved?: "plan" | "wrap" | "proposal" | null;
};

export type ToolOutput = { content: string; isError?: boolean };

const date = z.string().refine(isIsoDate, "date must be YYYY-MM-DD");
const n = z.number().finite().nullable().optional();
const s = z.string().trim().nullable().optional();
const nutrientShape = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, n])) as Record<(typeof NUTRIENT_KEYS)[number], typeof n>;

const foodRow = z.object({
  meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  item: z.string().trim().min(1),
  qty: n,
  unit: s,
  source: z.enum(["home", "out"]).optional(),
  cost: n,
  currency: z.string().trim().length(3).optional(),
  approx: z.boolean().optional(),
  food_slug: s,
  notes: s,
  ...nutrientShape,
});

const inputs = {
  log_food: z.object({ date, rows: z.array(foodRow).min(1).max(30) }),
  update_entry: z.object({
    entry_id: z.string().uuid(),
    patch: z.record(z.string(), z.unknown()),
  }),
  delete_entry: z.object({ entry_id: z.string().uuid() }),
  log_weight: z.object({ date, kg: z.number().min(20).max(400), as_typed: z.string().trim().max(200) }),
  log_grocery: z.object({
    date,
    total: z.number().finite().min(0),
    currency: z.string().trim().length(3).optional(),
    store: z.string().trim().min(1).max(100),
    notes: s,
    for_next_week: z.boolean().optional(),
  }),
  save_price_notes: z.object({ lines: z.array(z.string().trim().min(3).max(200)).min(1).max(30) }),
  save_food: z.object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug must be kebab-case"),
    name: z.string().trim().min(1),
    serving: z.string().trim().min(1),
    aliases: z.array(z.string().trim().min(1)).max(10).optional(),
    cost: n,
    currency: z.string().trim().length(3).optional(),
    source_default: z.enum(["home", "out"]).optional(),
    ...nutrientShape,
  }),
  get_history: z.object({ kind: z.enum(["entries", "weights", "workouts"]), from: date, to: date }),
  log_workout: workoutInput,
  save_plan: planInput,
  save_week_summary: summaryInput,
  propose_settings: proposalInput,
};

export type ToolName = keyof typeof inputs | "ask_user";

const norm = (item: string) => item.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const round = (x: number, dp = 1) => Math.round(x * 10 ** dp) / 10 ** dp;

/** Ready-to-quote line, so replies show money the same way as the app ("$41.32 of $100.00"). */
function spendLine(total: number, ctx: ChatContext) {
  const cur = ctx.settings.currency;
  const budget = ctx.household.weekly_budget;
  return `Food spend this week: ${money(total, cur)}${budget == null ? "" : ` of ${money(budget, cur)}`}`;
}

/** Compact day totals + week spend that the model quotes in its reply. */
async function dayState(run: ToolRun, day: string) {
  const { db, ctx } = run;
  const [rows, spend] = await Promise.all([
    db.from("entries").select("*").eq("user_id", ctx.userId).eq("date", day),
    getWeekSpend(db, weekStart(day), ctx.settings),
  ]);
  if (rows.error) throw new Error(rows.error.message);
  const t = dayTotals((rows.data ?? []) as Entry[], { base: ctx.settings.currency, rates: ctx.settings.rates });
  const s = ctx.settings;
  return {
    date: day,
    day_totals: {
      kcal: t.kcal,
      protein_g: t.protein_g,
      fiber_g: t.fiber_g,
      carbs_g: t.carbs_g,
      fat_g: t.fat_g,
      sodium_mg: t.sodium_mg,
      sat_fat_g: t.sat_fat_g,
      value_of_food_eaten: t.cost, // not spending; spend is week_spend.total
      rows_missing_kcal: t.missing.kcal || undefined,
    },
    targets: { kcal: s.kcal, protein_g: s.protein_g, fiber_g: s.fiber_g },
    week_spend: { total: spend.total, budget: ctx.household.weekly_budget, currency: s.currency },
    spend_line: spendLine(spend.total, ctx),
  };
}

async function slugToFood(run: ToolRun, slug: string | null | undefined) {
  if (!slug) return null;
  const known = run.ctx.foods.find((f) => f.slug === slug);
  if (known) return known;
  const { data } = await run.db.from("foods").select("id, slug, name, aliases, times_used").eq("slug", slug).maybeSingle();
  return (data as { id: string; times_used: number } | null) ?? null;
}

async function bumpFood(run: ToolRun, food: { id: string; times_used: number } | null) {
  if (!food) return;
  food.times_used += 1;
  await run.db.from("foods").update({ times_used: food.times_used }).eq("id", food.id);
}

/** Items logged before (any earlier row with the same name) that aren't saved foods yet. */
async function repeatsNotSaved(run: ToolRun, rows: Array<{ item: string; food_slug?: string | null }>, newIds: string[]) {
  const savedNames = new Set(run.ctx.foods.flatMap((f) => [f.name, ...(f.aliases ?? [])].map(norm)));
  const candidates = [...new Set(rows.filter((r) => !r.food_slug).map((r) => r.item))].filter(
    (item) => !savedNames.has(norm(item)),
  );
  const out: string[] = [];
  for (const item of candidates) {
    const { data, error } = await run.db
      .from("entries")
      .select("id")
      .eq("user_id", run.ctx.userId)
      .ilike("item", item.replace(/[%_\\]/g, "\\$&"))
      .not("id", "in", `(${newIds.join(",")})`)
      .limit(1);
    if (!error && data?.length) out.push(item);
  }
  return out;
}

/**
 * The second time an item is logged, save it as a food (per the portion just logged) and link the row.
 * Done by the server, not left to the model, so it always happens.
 */
async function autoSaveRepeats(
  run: ToolRun,
  payload: Array<Record<string, unknown> & { item: string; food_id: string | null }>,
  ids: string[],
): Promise<string[]> {
  const repeats = await repeatsNotSaved(
    run,
    payload.map((p) => ({ item: p.item, food_slug: p.food_id ? "linked" : null })),
    ids,
  );
  const added: string[] = [];
  for (const item of repeats) {
    const i = payload.findIndex((p) => p.item === item);
    const row = payload[i];
    const slug = slugify(item);
    if (!slug) continue;
    const qty = row.qty as number | null | undefined;
    const food = {
      user_id: run.ctx.userId,
      slug,
      name: item,
      serving: qty == null ? "1 serving" : `${qty} ${(row.unit as string | null) ?? ""}`.trim(),
      aliases: [],
      ...Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, (row[k] as number | null | undefined) ?? null])),
      cost: (row.cost as number | null | undefined) ?? null,
      currency: row.currency as string,
      source_default: (row.source as string) === "out" ? "out" : "home",
      times_used: 2,
    };
    const ins = await run.db.from("foods").upsert(food, { onConflict: "user_id,slug", ignoreDuplicates: true });
    if (ins.error) continue;
    const { data } = await run.db.from("foods").select("id").eq("user_id", run.ctx.userId).eq("slug", slug).maybeSingle();
    if (!data) continue;
    await run.db.from("entries").update({ food_id: data.id }).eq("id", ids[i]);
    added.push(item);
  }
  return added;
}

export async function executeTool(run: ToolRun, name: string, raw: unknown): Promise<ToolOutput> {
  const schema = inputs[name as keyof typeof inputs];
  if (!schema) return { content: `Unknown tool ${name}`, isError: true };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { content: `Invalid input at ${i?.path.join(".") || "(root)"}: ${i?.message}`, isError: true };
  }
  try {
    const result = await HANDLERS[name as keyof typeof inputs](run, parsed.data as never);
    return { content: JSON.stringify(result) };
  } catch (e) {
    return { content: e instanceof Error ? e.message : "Tool failed", isError: true };
  }
}

type Handlers = { [K in keyof typeof inputs]: (run: ToolRun, input: z.infer<(typeof inputs)[K]>) => Promise<unknown> };

const HANDLERS: Handlers = {
  async log_food(run, { date: day, rows }) {
    const { db, ctx } = run;
    let seq = await nextSeq(db, ctx.userId, day);
    const foods = await Promise.all(rows.map((r) => slugToFood(run, r.food_slug)));
    const payload = rows.map((r, i) => {
      const { food_slug, ...rest } = r;
      void food_slug;
      return {
        ...rest,
        user_id: ctx.userId,
        date: day,
        seq: seq++,
        source: r.source ?? "home",
        currency: (r.currency ?? ctx.settings.currency).toUpperCase(),
        approx: r.approx ?? false,
        food_id: foods[i]?.id ?? null,
        message_id: run.messageId,
      };
    });
    const { data, error } = await db.from("entries").insert(payload).select("id, item");
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((d) => d.id as string);
    ids.forEach((id) => run.touched.add(id));
    const seen = new Set<string>();
    for (const f of foods) {
      if (!f || seen.has(f.id)) continue;
      seen.add(f.id);
      await bumpFood(run, f);
    }
    const added = await autoSaveRepeats(run, payload, ids);
    return {
      entry_ids: ids,
      ...(await dayState(run, day)),
      ...(added.length ? { saved_foods_added: added } : {}),
    };
  },

  async update_entry(run, { entry_id, patch }) {
    const { food_slug, ...rest } = patch as Record<string, unknown> & { food_slug?: string | null };
    const p = entryPatch.safeParse(rest);
    if (!p.success) throw new Error(`Invalid patch: ${p.error.issues[0]?.path.join(".")} ${p.error.issues[0]?.message}`);
    const update: Record<string, unknown> = { ...normalizeSource(p.data) };
    if (food_slug !== undefined) update.food_id = (await slugToFood(run, food_slug))?.id ?? null;
    const { data, error } = await run.db.from("entries").update(update).eq("id", entry_id).select("id, date").maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("No row with that id");
    run.touched.add(data.id);
    return { updated: data.id, ...(await dayState(run, data.date)) };
  },

  async delete_entry(run, { entry_id }) {
    const { data, error } = await run.db.from("entries").delete().eq("id", entry_id).select("id, date").maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("No row with that id");
    run.touched.delete(data.id);
    return { deleted: data.id, ...(await dayState(run, data.date)) };
  },

  async log_weight(run, { date: day, kg, as_typed }) {
    const { db, ctx } = run;
    const { data, error } = await db
      .from("entries")
      .insert({
        user_id: ctx.userId,
        date: day,
        seq: await nextSeq(db, ctx.userId, day),
        meal: "weight",
        item: "Body weight",
        qty: round(kg, 2),
        unit: "kg",
        source: null,
        notes: as_typed,
        approx: false,
        message_id: run.messageId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    run.touched.add(data.id);
    const start = weekStart(day);
    const { data: w, error: wErr } = await db
      .from("entries")
      .select("meal, qty, date")
      .eq("user_id", ctx.userId)
      .eq("meal", "weight")
      .gte("date", addDays(start, -7))
      .lte("date", addDays(start, 6));
    if (wErr) throw new Error(wErr.message);
    const rows = (w ?? []) as Array<{ meal: "weight"; qty: number | null; date: string }>;
    const thisWeek = weekWeightAvg(rows.filter((r) => r.date >= start));
    const lastWeek = weekWeightAvg(rows.filter((r) => r.date < start));
    return {
      entry_id: data.id,
      kg: round(kg, 1),
      lb: round(kg / 0.45359237, 0),
      week_avg_kg: thisWeek.avg == null ? null : round(thisWeek.avg, 1),
      weigh_ins_this_week: thisWeek.count,
      prev_week_avg_kg: lastWeek.avg == null ? null : round(lastWeek.avg, 1),
    };
  },

  async log_grocery(run, { date: trip, total, currency, store, notes, for_next_week }) {
    const { db, ctx } = run;
    // Shopping for the coming week counts in that week: date it the coming Sunday, keep the real date in notes.
    const day = groceryDate(trip, for_next_week ?? false);
    const note = [notes, day !== trip ? `bought ${trip}` : null].filter(Boolean).join("; ");
    const { data, error } = await db
      .from("entries")
      .insert({
        user_id: ctx.userId,
        date: day,
        seq: await nextSeq(db, ctx.userId, day),
        meal: "grocery",
        item: store,
        cost: total,
        currency: (currency ?? ctx.settings.currency).toUpperCase(),
        source: "grocery",
        notes: note || null,
        approx: false,
        message_id: run.messageId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    run.touched.add(data.id);
    const spend = await getWeekSpend(db, weekStart(day), ctx.settings);
    return {
      entry_id: data.id,
      dated: day,
      // Only when it lands in another week than the one being viewed, so the reply mentions it only then.
      ...(weekStart(day) !== ctx.weekStart ? { week_note: `(counted in the week of ${shortDate(weekStart(day))})` } : {}),
      week_spend: { total: spend.total, groceries: spend.grocery, out: spend.out },
      spend_line: spendLine(spend.total, ctx),
      weekly_budget: ctx.household.weekly_budget,
      currency: ctx.settings.currency,
    };
  },

  async save_price_notes(run, { lines }) {
    const { db, ctx } = run;
    const { data, error } = await db
      .from("blueprint_sections")
      .select("id, body_md")
      .eq("user_id", ctx.userId)
      .eq("key", "stores_prices")
      .maybeSingle();
    if (error) throw new Error(error.message);
    const add = lines.map((l) => `  - ${l.replace(/^[-•*\s]+/, "")}`).join("\n");
    const header = "- Prices from receipts (saved in the app):";
    const body = data?.body_md ?? "";
    const next = body.includes(header) ? `${body}\n${add}` : `${body}${body ? "\n" : ""}${header}\n${add}`;
    const res = data
      ? await db.from("blueprint_sections").update({ body_md: next }).eq("id", data.id)
      : await db
          .from("blueprint_sections")
          .insert({ user_id: ctx.userId, key: "stores_prices", title: "Stores and prices", body_md: next, position: 4 });
    if (res.error) throw new Error(res.error.message);
    return { saved_lines: lines.length };
  },

  async save_food(run, input) {
    const { db, ctx } = run;
    const row = {
      ...input,
      user_id: ctx.userId,
      aliases: input.aliases ?? [],
      currency: (input.currency ?? ctx.settings.currency).toUpperCase(),
      source_default: input.source_default ?? "home",
    };
    const { data, error } = await db.from("foods").upsert(row, { onConflict: "user_id,slug" }).select("id, slug").single();
    if (error) throw new Error(error.message);
    // Link this message's rows of the same food, so they count as uses.
    const names = [input.name, ...(input.aliases ?? [])].map(norm);
    const ids = [...run.touched];
    if (ids.length) {
      const { data: rows } = await db.from("entries").select("id, item").in("id", ids).is("food_id", null);
      const match = (rows ?? []).filter((r) => names.includes(norm(r.item as string)) || norm(r.item as string) === norm(input.slug.replace(/-/g, " ")));
      if (match.length) {
        await db.from("entries").update({ food_id: data.id }).in("id", match.map((r) => r.id as string));
        await db.from("foods").update({ times_used: match.length }).eq("id", data.id).eq("times_used", 0);
      }
    }
    return { saved: data.slug };
  },

  async save_plan(run, input) {
    const start = run.modeWeek ?? run.ctx.weekStart;
    const plan = await savePlan(run.db, run.ctx.userId, start, input, run.ctx.household);
    run.saved = "plan";
    // v2 (docs/11): stock marks update the pantry, then Fill my week (code) fills the board for that week.
    let board_slots_added = 0;
    try {
      await pantryFromStock(run.db, (input.stock_check ?? []).map((m) => ({ item: m.item, state: m.state })));
      board_slots_added = await fillBoard(run.db, run.ctx.userId, start);
    } catch (e) {
      console.error("board fill after save_plan", e);
    }
    return { saved: true, week_start: start, grocery_total: plan.grocery_total, budget: plan.budget, currency: run.ctx.settings.currency, board_slots_added };
  },

  async save_week_summary(run, input) {
    const start = run.modeWeek ?? run.ctx.weekStart;
    if (!run.wrap) throw new Error("save_week_summary only works in Wrap mode");
    await saveWeekSummary(run.db, run.ctx.userId, start, run.wrap.stats, input);
    run.saved = "wrap";
    // v2: the wrap settles the household boss for that week (once; the second person sees the result).
    const boss = await bossFor(run.ctx.userId, start, true).catch((e) => (console.error("boss settle", e), null));
    return { saved: true, week_start: start, ...(boss ? { boss: { name: boss.name, damage_pct: boss.pct, result: boss.result } } : {}) };
  },

  async propose_settings(run, input) {
    const p = await saveProposal(run.db, run.ctx.userId, input);
    run.saved = "proposal";
    return { saved: true, proposal_id: p.id, note: "Pending: the user approves or rejects it on the Plan tab." };
  },

  async log_workout(run, input) {
    const res = await logWorkout(run.db, run.ctx.userId, input, run.messageId);
    run.workoutId = res.workout_id;
    return res;
  },

  async get_history(run, { kind, from, to }) {
    if (to < from) [from, to] = [to, from];
    if (addDays(from, 13) < to) from = addDays(to, 13 * -1);
    if (kind === "workouts") {
      const { data, error } = await run.db
        .from("workouts")
        .select("date, session_type, status, notes, workout_sets(exercise_name, weight, unit, reps, is_warmup, set_no)")
        .eq("user_id", run.ctx.userId)
        .gte("date", from)
        .lte("date", to)
        .order("date");
      if (error) throw new Error(error.message);
      const rows = (data ?? []).map((w) => {
        const sets = ((w.workout_sets ?? []) as Array<{ exercise_name: string } & SetLog & { set_no: number }>)
          .sort((a, b) => a.set_no - b.set_no)
          .reduce<Record<string, SetLog[]>>((m, s) => ((m[s.exercise_name] ??= []).push(s), m), {});
        const lifts = Object.entries(sets).map(([n, ss]) => `${n} ${setsText(ss)}`).join("; ");
        return `${w.date} ${w.session_type} ${w.status}${w.notes ? ` (${w.notes})` : ""}${lifts ? ": " + lifts : ""}`;
      });
      return { from, to, rows };
    }
    const q = run.db
      .from("entries")
      .select("date, meal, item, qty, unit, kcal, protein_g, cost, source")
      .eq("user_id", run.ctx.userId)
      .gte("date", from)
      .lte("date", to)
      .order("date")
      .order("seq")
      .limit(400);
    const { data, error } = kind === "weights" ? await q.eq("meal", "weight") : await q.neq("meal", "weight");
    if (error) throw new Error(error.message);
    const rows = (data ?? []).map((r) =>
      kind === "weights"
        ? `${r.date} ${r.qty} kg`
        : [r.date, r.meal, r.item, r.qty == null ? "" : `${r.qty} ${r.unit ?? ""}`.trim(), r.kcal, r.protein_g, r.cost, r.source].join(" | "),
    );
    return { from, to, rows };
  },
};
