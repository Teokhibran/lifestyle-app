// Next target for a lift (docs/04 "Training rules"):
// - every working set at the top of the rep range -> add the smallest step next time;
// - missed reps (a set below the range) two sessions running at the same weight -> keep the weight;
// - still failing (third session) -> drop about 10% and build back.
// Assisted machines count backwards: less assist is progress.

export type ProgExercise = {
  sets: number | null;
  rep_min: number | null;
  rep_max: number | null;
  step: number | null;
  step_unit: string | null; // "lb" | "kg"
  assisted?: boolean;
};

export type SetLog = { weight: number | null; unit: string | null; reps: number | null; is_warmup?: boolean };

/** One earlier session of the same lift, newest first in the list passed to nextTarget. */
export type PastSession = { sets: SetLog[] };

export type Flag = "up" | "build" | "hold" | "drop" | "new";

export type Target = {
  best: { weight: number; reps: number; unit: string } | null;
  sets_done: string; // "94 x 8, 8, 8"
  next_weight: number | null;
  next_reps_text: string;
  flag: Flag;
};

const LB_PER_KG = 2.20462;

function fmtW(w: number): string {
  return String(Math.round(w * 10) / 10);
}

function working(sets: SetLog[]): Array<{ weight: number; reps: number; unit: string }> {
  return sets
    .filter((s) => !s.is_warmup && s.weight != null && s.reps != null && s.reps > 0)
    .map((s) => ({ weight: Number(s.weight), reps: Number(s.reps), unit: s.unit ?? "lb" }));
}

/** The weight the session was judged at: heaviest set (least assist on assisted machines). */
function topWeight(sets: Array<{ weight: number }>, assisted: boolean): number {
  const ws = sets.map((s) => s.weight);
  return assisted ? Math.min(...ws) : Math.max(...ws);
}

/** Step in the unit the lift was logged in. */
export function stepIn(ex: ProgExercise, unit: string): number {
  const base = ex.step ?? (unit === "kg" ? 2.5 : 5);
  const from = ex.step_unit ?? unit;
  if (from === unit) return base;
  return from === "kg" ? base * LB_PER_KG : base / LB_PER_KG;
}

function roundTo(x: number, step: number): number {
  const r = Math.round(x / step) * step;
  return Math.round(r * 10) / 10;
}

function missed(sets: Array<{ weight: number; reps: number }>, w: number, repMin: number | null): boolean {
  return repMin != null && sets.filter((s) => s.weight === w).some((s) => s.reps < repMin);
}

/** "94 x 8, 8, 8" or "94 x 8, 90 x 10" when weights change. */
export function setsText(sets: SetLog[]): string {
  const ws = working(sets);
  if (!ws.length) return "-";
  const parts: string[] = [];
  let cur: number | null = null;
  for (const s of ws) {
    if (s.weight === cur) parts[parts.length - 1] += `, ${s.reps}`;
    else {
      parts.push(`${fmtW(s.weight)} x ${s.reps}`);
      cur = s.weight;
    }
  }
  return parts.join(", ");
}

export function nextTarget(ex: ProgExercise, current: SetLog[], previous: PastSession[] = []): Target {
  const assisted = !!ex.assisted;
  const ws = working(current);
  const sets_done = setsText(current);
  if (!ws.length) return { best: null, sets_done, next_weight: null, next_reps_text: "log weight and reps", flag: "new" };

  const w = topWeight(ws, assisted);
  const atW = ws.filter((s) => s.weight === w);
  const unit = atW[0].unit;
  const best = { weight: w, reps: Math.max(...atW.map((s) => s.reps)), unit };
  const range = ex.rep_min != null && ex.rep_max != null ? `${ex.rep_min}-${ex.rep_max}` : null;
  const step = stepIn(ex, unit);
  const prescribed = ex.sets ?? atW.length;

  // No rep range in the program: just repeat it.
  if (ex.rep_max == null) return { best, sets_done, next_weight: w, next_reps_text: `${fmtW(w)} again`, flag: "build" };

  const allTop = atW.length >= prescribed && atW.every((s) => s.reps >= (ex.rep_max as number));
  if (allTop) {
    const next = roundTo(assisted ? Math.max(0, w - step) : w + step, 0.1);
    return {
      best,
      sets_done,
      next_weight: next,
      next_reps_text: `${fmtW(next)} x ${range}${assisted ? " (less assist)" : ""}`,
      flag: "up",
    };
  }

  if (missed(ws, w, ex.rep_min)) {
    // Count consecutive earlier sessions at the same weight that also missed.
    let streak = 1;
    for (const p of previous) {
      const pw = working(p.sets);
      if (!pw.length || topWeight(pw, assisted) !== w || !missed(pw, w, ex.rep_min)) break;
      streak++;
    }
    if (streak >= 3) {
      const next = roundTo(assisted ? w * 1.1 : w * 0.9, step);
      return { best, sets_done, next_weight: next, next_reps_text: `drop to ${fmtW(next)} x ${range}, build back`, flag: "drop" };
    }
    if (streak === 2) {
      return { best, sets_done, next_weight: w, next_reps_text: `keep ${fmtW(w)}, aim ${ex.rep_min}+ on every set`, flag: "hold" };
    }
  }

  return {
    best,
    sets_done,
    next_weight: w,
    next_reps_text: `${Array(prescribed).fill(ex.rep_max).join("-")} at ${fmtW(w)}`,
    flag: "build",
  };
}
