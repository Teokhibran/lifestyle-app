import Link from "next/link";
import { LineChart, type ChartPoint } from "@/components/LineChart";
import { cap } from "@/components/WeekStrip";
import { addDays, shortDate, todayIn, weekStart } from "@/lib/dates";
import { kgToLb } from "@/lib/entries";
import { fmt } from "@/lib/format";
import { liftSeries, weeklyWeights } from "@/lib/progress";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";
import { loadProgram } from "@/lib/server/training";

export const metadata = { title: "Progress" };

const RANGES = {
  "12w": { label: "12 weeks", days: 84 },
  "6m": { label: "6 months", days: 182 },
  all: { label: "All", days: 0 },
} as const;
type Range = keyof typeof RANGES;
const ORDER = ["push", "pull", "legs", "upper", "lower", "cardio", "other"];

const day = (d: string) =>
  Date.UTC(
    Number(d.slice(0, 4)),
    Number(d.slice(5, 7)) - 1,
    Number(d.slice(8, 10)),
  ) / 86_400_000;

export default async function ProgressPage({
  searchParams,
}: PageProps<"/progress">) {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const r = (await searchParams).range;
  const range: Range = r === "6m" || r === "all" ? r : "12w";
  const from = RANGES[range].days
    ? addDays(weekStart(today), -RANGES[range].days)
    : "1900-01-01";

  const [weights, sets, program] = await Promise.all([
    supabase
      .from("entries")
      .select("date, qty")
      .eq("user_id", userId)
      .eq("meal", "weight")
      .gte("date", from)
      .order("date"),
    supabase
      .from("workout_sets")
      .select(
        "exercise_id, exercise_name, weight, reps, unit, is_warmup, workout_id, workouts!inner(date, status)",
      )
      .eq("user_id", userId)
      .eq("workouts.status", "done")
      .gte("workouts.date", from)
      .limit(5000),
    loadProgram(supabase, userId),
  ]);
  if (weights.error) throw new Error(weights.error.message);
  if (sets.error) throw new Error(sets.error.message);

  // Weight: weekly averages (the line) over single weigh-ins (faint dots), with the goal.
  const rows = (weights.data ?? []).map((w) => ({
    date: w.date as string,
    kg: w.qty == null ? null : Number(w.qty),
  }));
  const weeks = weeklyWeights(rows);
  const points: ChartPoint[] = weeks.map((w) => ({
    x: day(w.week_start) + 3,
    y: w.avg,
    value: `${fmt(w.avg, 1)} kg · ${fmt(kgToLb(w.avg), 0)} lb`,
    title: `Week of ${shortDate(w.week_start)}`,
    sub: `${w.count} weigh-in${w.count === 1 ? "" : "s"}${w.count > 1 ? `, ${fmt(w.min, 1)}–${fmt(w.max, 1)} kg` : ""}`,
  }));
  const faint = rows
    .filter((x) => x.kg != null)
    .map((x) => ({ x: day(x.date), y: x.kg as number }));
  const xTicks =
    weeks.length > 1
      ? [weeks[0], weeks[weeks.length - 1]].map((w) => ({
          x: day(w.week_start) + 3,
          text: shortDate(w.week_start),
        }))
      : [];
  const latest = weeks.at(-1);
  const prev = weeks.at(-2);
  const delta =
    latest && prev ? Math.round((latest.avg - prev.avg) * 10) / 10 : null;
  const goal = settings.goal_weight_kg;
  const losing =
    goal != null && settings.start_weight_kg != null
      ? goal < settings.start_weight_kg
      : true;

  // Lifts: top weight per session, one small chart per lift, grouped by session.
  const flat = (sets.data ?? []).map((s) => ({
    ...s,
    date: (s.workouts as unknown as { date: string }).date,
  }));
  const series = liftSeries(flat, program);
  const slot = (id: string | null) => program.find((p) => p.id === id);
  const groups = ORDER.map((kind) => ({
    kind,
    list: series
      .filter((s) => (slot(s.exercise_id)?.session_type ?? "other") === kind)
      .sort(
        (a, b) =>
          (slot(a.exercise_id)?.position ?? 99) -
          (slot(b.exercise_id)?.position ?? 99),
      ),
  })).filter((g) => g.list.length);

  return (
    <section className="flex flex-col gap-5 px-4 pt-4 pb-4">
      <h1 className="text-2xl font-semibold">Progress</h1>

      {/* One row of filters above the charts it scopes. */}
      <nav aria-label="Time range" className="flex gap-2">
        {(Object.keys(RANGES) as Range[]).map((k) => (
          <Link
            key={k}
            href={`/progress?range=${k}`}
            aria-current={k === range ? "true" : undefined}
            className={`flex min-h-11 items-center rounded-xl border px-3 text-sm ${k === range ? "border-accent bg-accent text-[var(--accent-fg)]" : "border-line"}`}
          >
            {RANGES[k].label}
          </Link>
        ))}
      </nav>

      <div className="flex flex-col gap-3">
        <h2 className="font-semibold">Weight, weekly average</h2>
        {latest ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface p-3">
                <div className="text-xs text-muted">Latest week</div>
                <div className="text-lg font-semibold">
                  {fmt(latest.avg, 1)} kg
                </div>
                <div className="text-xs text-muted">
                  {fmt(kgToLb(latest.avg), 0)} lb
                </div>
              </div>
              <div className="rounded-xl bg-surface p-3">
                <div className="text-xs text-muted">vs week before</div>
                <div
                  className={`text-lg font-semibold ${delta == null ? "" : delta < 0 === losing ? "text-accent" : delta === 0 ? "" : "text-red-600 dark:text-red-400"}`}
                >
                  {delta == null
                    ? "–"
                    : `${delta > 0 ? "+" : delta < 0 ? "−" : "±"}${fmt(Math.abs(delta), 1)} kg`}
                </div>
                <div className="text-xs text-muted">
                  {prev ? `from ${fmt(prev.avg, 1)}` : "one week only"}
                </div>
              </div>
              <div className="rounded-xl bg-surface p-3">
                <div className="text-xs text-muted">To goal</div>
                <div className="text-lg font-semibold">
                  {goal == null
                    ? "–"
                    : `${fmt(Math.abs(latest.avg - goal), 1)} kg`}
                </div>
                <div className="text-xs text-muted">
                  {goal == null
                    ? "set it in Settings"
                    : `goal ${fmt(goal, 1)} kg`}
                </div>
              </div>
            </div>
            <LineChart
              label="Weekly average weight in kg"
              points={points}
              faint={faint}
              refLine={
                goal != null
                  ? { y: goal, label: `Goal ${fmt(goal, 0)}` }
                  : undefined
              }
              xTicks={xTicks}
              endText={fmt(latest.avg, 1)}
              height={200}
            />
            <p className="text-xs text-muted">
              Line: weekly averages. Faint dots: single weigh-ins. Tap the chart
              to read a week.
            </p>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm text-accent">
                Weeks as a table
              </summary>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="py-1 font-medium">Week of</th>
                    <th className="py-1 text-right font-medium">Avg kg</th>
                    <th className="py-1 text-right font-medium">lb</th>
                    <th className="py-1 text-right font-medium">Weigh-ins</th>
                  </tr>
                </thead>
                <tbody>
                  {[...weeks].reverse().map((w) => (
                    <tr
                      key={w.week_start}
                      className="border-t border-line tabular-nums"
                    >
                      <td className="py-1.5">{shortDate(w.week_start)}</td>
                      <td className="py-1.5 text-right">{fmt(w.avg, 1)}</td>
                      <td className="py-1.5 text-right">
                        {fmt(kgToLb(w.avg), 0)}
                      </td>
                      <td className="py-1.5 text-right">{w.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : (
          <p className="text-sm text-muted">
            No weigh-ins in this range yet. Type your weight in the Log, e.g.
            &quot;74.4 this morning&quot;.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="font-semibold">Lifts, top set per session</h2>
        {groups.length === 0 && (
          <p className="text-sm text-muted">
            No sessions logged in this range yet.
          </p>
        )}
        {groups.map((g) => (
          <div key={g.kind} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">
              {cap(g.kind)}
            </h3>
            {g.list.map((s) => {
              const first = s.points[0];
              const last = s.points[s.points.length - 1];
              const change = last.weight - first.weight;
              const better = s.assisted ? change < 0 : change > 0;
              return (
                <div
                  key={s.key}
                  className="flex flex-col gap-1 rounded-xl border border-line p-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {s.name}
                      </span>
                      {s.done_as !== s.name && (
                        <span className="block truncate text-xs text-muted">
                          as {s.done_as}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <strong>
                        {fmt(last.weight, 1)} x {last.reps}
                      </strong>{" "}
                      <span className="text-muted">{last.unit}</span>
                      <span
                        className={`block text-xs ${s.points.length < 2 || change === 0 ? "text-muted" : better ? "text-accent" : "text-red-600 dark:text-red-400"}`}
                      >
                        {s.points.length < 2
                          ? "1 session so far"
                          : change === 0
                            ? `same as ${shortDate(first.date)}`
                            : `${change > 0 ? "+" : "−"}${fmt(Math.abs(change), 1)} ${last.unit} since ${shortDate(first.date)}`}
                        {s.assisted ? " · assist, less is better" : ""}
                      </span>
                    </span>
                  </div>
                  {s.points.length < 2 ? (
                    <p className="text-xs text-muted">
                      The chart starts after your next {s.name.toLowerCase()}{" "}
                      session.
                    </p>
                  ) : (
                    <LineChart
                      label={`${s.name}: top weight per session`}
                      points={s.points.map((p) => ({
                        x: day(p.date),
                        y: p.weight,
                        value: `${fmt(p.weight, 1)} ${p.unit} x ${p.reps}`,
                        title: shortDate(p.date),
                      }))}
                      xTicks={
                        s.points.length > 1
                          ? [first, last].map((p) => ({
                              x: day(p.date),
                              text: shortDate(p.date),
                            }))
                          : [
                              {
                                x: day(first.date),
                                text: shortDate(first.date),
                              },
                            ]
                      }
                      endText={fmt(last.weight, 1)}
                      height={120}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
