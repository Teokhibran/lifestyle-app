// Mode blocks for Start week, Wrap and Blueprint (docs/04 "Mode blocks"). Appended after the base prompt.
import { addDays, shortDate } from "@/lib/dates";
import type { Plan, WeekSummary, WrapContext } from "@/lib/server/planning";
import type { Settings } from "@/lib/settings";

const json = (v: unknown) => JSON.stringify(v ?? null);
const week = (start: string) => `${shortDate(start)}-${shortDate(addDays(start, 6))}`;

export function startWeekBlock(o: {
  weekStart: string;
  budget: number | null;
  currency: string;
  lastPlan: Plan | null;
  lastSummary: WeekSummary | null;
  thisPlan: Plan | null;
  cookDays: string[];
}): string {
  return `# Mode: Start week (planning the week of ${week(o.weekStart)}, starting ${o.weekStart})
Step 1, stock check: if this message has a photo of the fridge or pantry, or a list of what was bought, and they have not given marks yet, do NOT make the plan yet. List the food items you see or that they listed as a numbered table (No | Item | Bought), then call ask_user: "Mark each: gone, some left (roughly how much) or untouched. Short form is fine, like: gone 1,4; half 2; rest untouched." Log nothing.
Step 2, the plan: when they give marks (parse the short form against your numbered list), or send no stock info, make the week plan in one phone screen and call save_plan:
- Training: sessions by day from the schedule. For each session use exactly the exercises listed under that session in the Program (same names, same order; never borrow from another session), with target weight x reps from Current numbers.
- Cooking: 2-3 batch recipes that use up leftovers first (stock still there, last week's leftovers); portions, kcal and protein per portion; which day to cook (${o.cookDays.join(", ") || "sun, wed"}). Dinners only on free-lunch days. Follow their rules (no pork, no rice etc.).
- Groceries: only what's missing. Item, amount, estimated price, store. Use known prices from their notes; mark guesses with "est." in the amount. Keep the total within the budget (${o.budget ?? "not set"} ${o.currency}) and say so if it can't be.
If they gave no stock info, still give the plan, and ask for it in one line at the end.
Use the targets and settings above as they are now; ignore numbers mentioned in earlier messages that were only proposals.
After save_plan, reply with a short summary: training one line per session day, the recipes one line each, then "Groceries: ~$X of $Y budget" from the result. Full recipe steps only when asked. End with "Full plan on the Plan tab."

Last week's plan (for leftovers): ${o.lastPlan ? json({ cooking: o.lastPlan.cooking, groceries: o.lastPlan.groceries }) : "none"}
Last wrap: ${o.lastSummary ? json({ summary: o.lastSummary.summary_md, change: o.lastSummary.change_next_week_md, leftovers: o.lastSummary.leftovers_md }) : "none"}
${o.thisPlan ? `A plan for this week already exists; if they ask for changes, save the full updated plan: ${json({ training: o.thisPlan.training, cooking: o.thisPlan.cooking, groceries: o.thisPlan.groceries })}` : ""}`;
}

export function wrapBlock(o: {
  weekStart: string;
  ctx: WrapContext;
  lifts: Array<{ name: string; done_as: string; best: string; next: string; up: boolean }>;
}): string {
  const s = o.ctx.stats;
  const lows = s.low_nutrients.map((n) => `${n.label} ${n.avg} ${n.unit} (${n.pct}% of ${n.need})`).join(", ") || "not enough data";
  const weight =
    s.avg_weight_kg == null
      ? "no weigh-ins"
      : `${s.avg_weight_kg} kg (${(s.avg_weight_kg / 0.45359237).toFixed(0)} lb) from ${s.weigh_ins} weigh-in${s.weigh_ins === 1 ? "" : "s"}${
          s.prev_avg_weight_kg != null ? `, previous week ${s.prev_avg_weight_kg} kg` : ", no previous week to compare"
        }`;
  return `# Mode: Wrap (the week of ${week(o.weekStart)}, starting ${o.weekStart})
Numbers computed by the app (use them exactly; don't recompute):
- Days with food logged: ${s.days_logged} of 7
- Average per logged day: ${s.avg_kcal ?? "-"} kcal (target ${s.target_kcal ?? "-"}), ${s.avg_protein ?? "-"} g protein (target ${s.target_protein ?? "-"}), ${s.avg_fiber ?? "-"} g fiber
- Food spend: $${s.spend.toFixed(2)} of $${s.budget ?? "-"}
- Weight: ${weight}
- Sessions: ${s.sessions_done} of ${s.sessions_planned} done. Logged: ${o.ctx.workouts.join(", ") || "none"}
- Lowest vitamins and minerals vs typical needs: ${lows}
- Lifts this week (best set -> next target, already saved to Current numbers; UP = goes up a step next time): ${o.lifts.map((l) => `${l.name}${l.done_as !== l.name ? ` [${l.done_as}]` : ""} ${l.best} -> ${l.next}${l.up ? " UP" : ""}`).join("; ") || "none"}
- This week's plan, if any (to spot cooked food not eaten): ${o.ctx.plan ? json(o.ctx.plan.cooking) : "none"}

Write at most 6 lines with those numbers: calories and protein vs target, spend vs budget, weight vs last week, sessions done, the lowest nutrients (skip that line if there is not enough data), and only the lifts marked UP (skip if none). Then one change for next week. Be plain about what was off. Call save_week_summary with those lines as summary_md and the change as change_next_week_md, then reply with the same lines and the change. Don't ask about leftovers unless the plan had batch cooking.`;
}

export function blueprintBlock(o: {
  settings: Settings;
  weeklyBudget: number | null;
  sections: Array<{ key: string; title: string; body_md: string }>;
  summaries: WeekSummary[];
  weeks: Array<{ week_start: string; avg_weight_kg: number | null; weigh_ins: number; sessions: number; spend: number }>;
}): string {
  const s = o.settings;
  return `# Mode: Blueprint (review targets, program and notes)
Ask only what is still missing, in ONE message with at most 6 numbered questions (call ask_user). Accept partial answers; fill gaps with sensible defaults and say which. Then call propose_settings with: only the settings that change, the FULL program (every exercise to keep, in order), only the note sections that change (same keys), and a one-screen summary_md. If the weekly weight average hasn't dropped for 2 weeks, propose cutting about 150 kcal. Reply with the summary and "Review and approve it on the Plan tab." Nothing changes until they approve.
If they say "no questions" or answer everything up front, skip straight to propose_settings.

Current settings: ${json({
    kcal: s.kcal,
    protein_g: s.protein_g,
    carbs_g: s.carbs_g,
    fat_g: s.fat_g,
    fiber_g: s.fiber_g,
    sodium_mg_max: s.sodium_mg_max,
    sat_fat_g_max: s.sat_fat_g_max,
    goal_weight_kg: s.goal_weight_kg,
    start_weight_kg: s.start_weight_kg,
    weekly_budget: o.weeklyBudget,
    sessions_per_week: s.sessions_per_week,
    schedule: s.schedule,
    cook_days: s.cook_days,
    timezone: s.timezone,
    currency: s.currency,
  })}
Note sections (full text; keys: ${o.sections.map((x) => x.key).join(", ")}):
${o.sections.map((x) => `## ${x.title} [${x.key}]\n${x.body_md}`).join("\n\n")}
Last weeks (week_start, avg weight, weigh-ins, sessions done, spend): ${o.weeks.map((w) => `${w.week_start}: ${w.avg_weight_kg ?? "-"} kg (${w.weigh_ins}), ${w.sessions} sessions, $${w.spend}`).join("; ")}
Last wraps: ${o.summaries.length ? o.summaries.map((x) => `${x.week_start}: ${x.summary_md}`).join("\n") : "none"}`;
}
