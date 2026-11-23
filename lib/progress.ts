// Data for the Progress charts: weekly weight averages and each lift's top set per session.
import { weekStart } from "./dates";
import { normName } from "./exercise-match";

export type WeekWeight = { week_start: string; avg: number; count: number; min: number; max: number };

/** Weekly averages (Sunday weeks) of weigh-ins, oldest first. */
export function weeklyWeights(rows: Array<{ date: string; kg: number | null }>): WeekWeight[] {
  const by = new Map<string, number[]>();
  for (const r of rows) {
    if (r.kg == null || !Number.isFinite(r.kg)) continue;
    const w = weekStart(r.date);
    by.set(w, [...(by.get(w) ?? []), r.kg]);
  }
  return [...by.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([week_start, kg]) => ({
      week_start,
      avg: Math.round((kg.reduce((a, b) => a + b, 0) / kg.length) * 10) / 10,
      count: kg.length,
      min: Math.min(...kg),
      max: Math.max(...kg),
    }));
}

export type LiftPoint = { date: string; weight: number; reps: number; unit: string };
export type LiftSeries = { key: string; exercise_id: string | null; name: string; done_as: string; assisted: boolean; points: LiftPoint[] };

type SetRow = {
  exercise_id: string | null;
  exercise_name: string;
  weight: number | null;
  reps: number | null;
  unit: string | null;
  is_warmup: boolean;
  date: string;
  workout_id: string;
};

/**
 * One point per session per lift (and version done): the top working weight (least assist on assisted
 * machines) and the best reps at it. Lifts are keyed by program slot + version, like Current numbers.
 */
export function liftSeries(
  sets: SetRow[],
  program: Array<{ id: string; name: string; assisted: boolean }>,
): LiftSeries[] {
  const sessions = new Map<string, { s: SetRow[]; key: string }>();
  for (const r of sets) {
    if (r.is_warmup || r.weight == null || r.reps == null || r.reps <= 0) continue;
    const key = `${r.exercise_id ?? "-"}|${normName(r.exercise_name)}`;
    const sk = `${key}|${r.workout_id}`;
    if (!sessions.has(sk)) sessions.set(sk, { s: [], key });
    sessions.get(sk)!.s.push(r);
  }
  const series = new Map<string, LiftSeries>();
  for (const { s, key } of sessions.values()) {
    const ex = program.find((p) => p.id === s[0].exercise_id);
    const assisted = ex?.assisted ?? false;
    const ws = s.map((r) => Number(r.weight));
    const top = assisted ? Math.min(...ws) : Math.max(...ws);
    const reps = Math.max(...s.filter((r) => Number(r.weight) === top).map((r) => Number(r.reps)));
    if (!series.has(key))
      series.set(key, { key, exercise_id: s[0].exercise_id, name: ex?.name ?? s[0].exercise_name, done_as: s[0].exercise_name, assisted, points: [] });
    series.get(key)!.points.push({ date: s[0].date, weight: top, reps, unit: s[0].unit ?? "lb" });
  }
  for (const v of series.values()) v.points.sort((a, b) => (a.date < b.date ? -1 : 1));
  return [...series.values()];
}

/** Clean axis ticks around [min, max] (about `count` of them), so labels are round numbers. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const out: number[] = [];
  // Always end at or above max, so no point sits outside the plot.
  for (let v = start; out.length === 0 || out[out.length - 1] < max; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
