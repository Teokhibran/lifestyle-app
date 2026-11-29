// Lift records for the game (docs/10 PRs, docs/06 lift levels). Pure. Weights compare in the unit logged.
export type LoggedSet = { weight: number | null; reps: number | null; is_warmup?: boolean | null };
export type Top = { weight: number; reps: number };

/** Best working set: heaviest (lightest when assisted), then most reps. */
export function topSet(sets: LoggedSet[], assisted = false): Top | null {
  let best: Top | null = null;
  for (const s of sets) {
    if (s.is_warmup || s.weight == null || s.reps == null || s.reps < 1) continue;
    const t = { weight: s.weight, reps: s.reps };
    if (!best || better(t, best, assisted)) best = t;
  }
  return best;
}

export function better(a: Top, b: Top, assisted = false): boolean {
  if (a.weight !== b.weight) return assisted ? a.weight < b.weight : a.weight > b.weight;
  return a.reps > b.reps;
}

/** A PR beats every earlier session's top set; the very first session isn't one. */
export function isPR(previous: Top[], current: Top | null, assisted = false): boolean {
  if (!current || !previous.length) return false;
  return previous.every((p) => better(current, p, assisted));
}

/** Lift level: 1 + the number of sessions that set a new best weight (docs/06 "Bench Lv 4"). */
export function liftLevel(tops: Top[], assisted = false): number {
  let level = 1;
  let best: number | null = null;
  for (const t of tops) {
    if (best != null && (assisted ? t.weight < best : t.weight > best)) level++;
    if (best == null || (assisted ? t.weight < best : t.weight > best)) best = t.weight;
  }
  return level;
}

/** Rest between sets (docs/06): 2-3 min for the first two lifts of the session, 60-90 s after. */
export const restSeconds = (liftIndex: number) => (liftIndex < 2 ? 150 : 75);

/** Session volume; per-side lifts count both sides. */
export function volume(sets: Array<LoggedSet & { perSide?: boolean }>): number {
  return Math.round(sets.reduce((v, s) => v + (s.is_warmup || s.weight == null || s.reps == null ? 0 : s.weight * s.reps * (s.perSide ? 2 : 1)), 0));
}
