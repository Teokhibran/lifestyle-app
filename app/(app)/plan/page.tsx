import Link from "next/link";
import { GroceryChecklist, ProposalCard, RecipeCard } from "@/components/PlanWidgets";
import { Markdown } from "@/components/Markdown";
import { Screen } from "@/components/Screen";
import { PlanBoard } from "@/components/plan/PlanBoard";
import { loadBoard } from "@/lib/plan/server";
import { weekDays, weekdayKey } from "@/lib/dates";
import { cap } from "@/components/WeekStrip";
import { addDays, isIsoDate, shortDate, todayIn, weekLabel, weekStart } from "@/lib/dates";
import { fmt, money } from "@/lib/format";
import { proposalDiff } from "@/lib/proposal-diff";
import { getSettings, getWeekSpend } from "@/lib/server/data";
import { loadPlan, loadSummaries, pendingProposal, planningWeek } from "@/lib/server/planning";
import { requireSession } from "@/lib/server/session";
import { loadProgram } from "@/lib/server/training";

export const metadata = { title: "Plan" };

const DAY = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" } as const;

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const { supabase, userId } = await requireSession();
  const { settings, household } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const sp = await searchParams;
  const param = sp.week;
  const week = typeof param === "string" && isIsoDate(param) ? weekStart(param) : planningWeek(today);
  const cur = settings.currency;

  const [board, plan, summaries, proposal, spend, weekRows] = await Promise.all([
    loadBoard(supabase, userId, week),
    loadPlan(supabase, userId, week),
    loadSummaries(supabase, userId, 12),
    pendingProposal(supabase, userId),
    getWeekSpend(supabase, week, settings),
    supabase
      .from("entries")
      .select("date, meal, kcal, protein_g")
      .eq("user_id", userId)
      .in("meal", ["breakfast", "lunch", "dinner", "snack"])
      .gte("date", week)
      .lte("date", addDays(week, 6)),
  ]);
  // This person's averages per logged day (same as the wrap: days with food rows).
  const perDay = new Map<string, { kcal: number; protein: number }>();
  for (const r of (weekRows.data ?? []) as Array<{ date: string; kcal: number | null; protein_g: number | null }>) {
    const d = perDay.get(r.date) ?? { kcal: 0, protein: 0 };
    d.kcal += r.kcal ?? 0;
    d.protein += r.protein_g ?? 0;
    perDay.set(r.date, d);
  }
  const loggedDays = [...perDay.values()];
  const avgKcal = loggedDays.length ? loggedDays.reduce((a, d) => a + d.kcal, 0) / loggedDays.length : null;
  const avgProtein = loggedDays.length ? loggedDays.reduce((a, d) => a + d.protein, 0) / loggedDays.length : null;
  const budget = household.weekly_budget;
  const summary = summaries.find((s) => s.week_start === week) ?? null;

  let diff = null;
  if (proposal) {
    const [program, sections] = await Promise.all([
      loadProgram(supabase, userId),
      supabase.from("blueprint_sections").select("key, body_md").eq("user_id", userId),
    ]);
    diff = proposalDiff(
      { settings: { ...settings, weekly_budget: household.weekly_budget }, program, sections: sections.data ?? [] },
      proposal,
    );
  }

  const isPast = addDays(week, 6) < today;
  const button = (href: string, title: string, sub: string, primary = false) => (
    <Link href={href} className={`flex min-h-16 flex-col justify-center rounded-2xl px-4 py-2 ${primary ? "bg-accent text-[var(--accent-fg)]" : "card"}`}>
      <span className="num font-semibold">{title}</span>
      <span className={`text-xs ${primary ? "opacity-80" : "text-muted"}`}>{sub}</span>
    </Link>
  );

  return (
    <Screen title="Plan">
      <div className="flex items-center gap-2">
        <Link href={`/plan?week=${addDays(week, -7)}`} aria-label="Previous week" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-card text-lg text-muted">
          ‹
        </Link>
        <div className="flex-1 text-center">
          <div className="num text-lg font-bold">{weekLabel(week)}</div>
          <div className="text-xs text-muted">{board.slots.length ? `${board.slots.length} meals planned${board.slots.every((x) => x.locked) ? " · locked" : ""}` : "Nothing planned yet"}</div>
        </div>
        <Link href={`/plan?week=${addDays(week, 7)}`} aria-label="Next week" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-card text-lg text-muted">
          ›
        </Link>
      </div>

      <div className="card grid grid-cols-3 gap-2 p-3">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-muted">Food spend</span>
          <span className="num text-lg font-bold text-gold-ink">{money(spend.total, cur)}</span>
          {budget != null && <span className="text-[11px] text-muted">of {money(budget, cur)}</span>}
          {budget != null && (
            <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
              <div className={`h-full rounded-full ${spend.total > budget ? "bg-danger" : "bg-gold"}`} style={{ width: `${Math.min(100, (spend.total / budget) * 100)}%` }} />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-muted">Avg kcal</span>
          <span className="num text-lg font-bold text-kcal-ink">{avgKcal == null ? "–" : fmt(avgKcal)}</span>
          <span className="text-[11px] text-muted">of {fmt(settings.kcal)}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-muted">Avg protein</span>
          <span className="num text-lg font-bold text-protein-ink">{avgProtein == null ? "–" : `${fmt(avgProtein)} g`}</span>
          <span className="text-[11px] text-muted">of {fmt(settings.protein_g)} g</span>
        </div>
      </div>

      <PlanBoard
        week={week}
        days={weekDays(week)}
        today={today}
        slots={board.slots}
        recipes={board.recipes.map(({ ingredients, ...r }) => (void ingredients, r))}
        leftovers={board.leftovers}
        batches={board.batches}
        targets={{ kcal: settings.kcal ?? 1900, protein: settings.protein_g ?? 140 }}
        sessions={Object.fromEntries(weekDays(week).map((d) => [d, settings.schedule?.[weekdayKey(d)] ?? "rest"]))}
        currency={cur}
        addRecipe={typeof sp.add === "string" && /^[0-9a-f-]{36}$/.test(sp.add) ? sp.add : null}
        locked={!!board.grocery?.locked_at && board.slots.length > 0 && board.slots.every((x) => x.locked)}
      />

      {proposal && diff && <ProposalCard id={proposal.id} summary={proposal.summary_md} diff={diff} />}

      <div className="flex flex-col gap-2">
        {!isPast && button(`/log?mode=start_week&week=${week}`, plan ? "Redo the week plan" : "Start week", "Stock check, training, cooking, groceries", !plan)}
        {button(`/log?mode=wrap&week=${week}`, summary ? "Redo the wrap" : "Wrap", "How the week went, one change for next week", isPast && !summary)}
        {button("/log?mode=blueprint", "Blueprint", "Review targets and program; you approve changes")}
      </div>

      {plan ? (
        <>
          {plan.training?.length > 0 && (
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Training</h2>
              <table className="w-full text-sm">
                <tbody>
                  {plan.training.map((t) => (
                    <tr key={t.day} className="border-t border-line align-top">
                      <td className="w-12 py-2 font-medium">{DAY[t.day]}</td>
                      <td className="py-2">
                        <span className="font-medium">{cap(t.session)}</span>
                        {t.exercises?.length ? (
                          <span className="block text-muted">{t.exercises.map((e) => (e.target ? `${e.name} ${e.target}` : e.name)).join(" · ")}</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {plan.cooking?.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Cooking</h2>
              {plan.cooking.map((r, i) => (
                <RecipeCard key={`${r.name}-${i}`} week={week} index={i} recipe={r} />
              ))}
            </div>
          )}

          <GroceryChecklist week={week} items={plan.groceries ?? []} total={plan.grocery_total} budget={plan.budget} currency={cur} />

          {plan.stock_check?.length ? (
            <details className="card px-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm text-link">Stock check ({plan.stock_check.length} items)</summary>
              <ul className="pb-3 text-sm">
                {plan.stock_check.map((s, i) => (
                  <li key={i} className="flex justify-between border-t border-line py-1.5">
                    <span>{s.item}</span>
                    <span className="text-muted">{s.state === "some" ? s.left_text || "some left" : s.state}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {plan.notes_md && (
            <div className="text-sm text-muted">
              <Markdown>{plan.notes_md}</Markdown>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted">{isPast ? "No plan was made for this week." : "No plan yet for this week. Tap Start week."}</p>
      )}

      {summary && (
        <div className="flex flex-col gap-2 card p-4">
          <h2 className="font-semibold">Wrap</h2>
          <div className="text-sm">
            <Markdown>{String(summary.summary_md ?? "")}</Markdown>
          </div>
          {summary.change_next_week_md && (
            <p className="text-sm">
              <strong>Next week:</strong> {summary.change_next_week_md}
            </p>
          )}
          <a href={`/api/export/csv?weekStart=${week}`} className="btn-secondary flex items-center justify-center">
            Export CSV
          </a>
        </div>
      )}
      {!summary && (
        <a href={`/api/export/csv?weekStart=${week}`} className="self-start text-sm text-link">
          Export this week as CSV
        </a>
      )}

      {summaries.length > 0 && (
        <div className="flex flex-col gap-1 pb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Past weeks</h2>
          <ul className="divide-y divide-line card">
            {summaries.map((s) => (
              <li key={s.week_start}>
                <Link href={`/plan?week=${s.week_start}`} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                  <span>Week of {shortDate(s.week_start)}</span>
                  <span className="text-sm text-muted">
                    {fmt(s.avg_kcal as number | null)} kcal · {fmt(s.avg_protein as number | null)} g · {money(s.spend as number | null, cur)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Screen>
  );
}
