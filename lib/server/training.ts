// Training reads and writes, as the signed-in user (RLS on). Used by Claude's log_workout tool and /api/workouts.
import { matchExercise, normName } from "@/lib/exercise-match";
import { nextTarget, type Flag, type PastSession, type SetLog } from "@/lib/progression";
import { addDays, weekDays, weekdayKey } from "@/lib/dates";
import { SESSION_KINDS } from "@/lib/workout-schema";
import type { Session } from "./session";

type Db = Session["supabase"];

export type SessionKind = (typeof SESSION_KINDS)[number];

export type Exercise = {
  id: string;
  session_type: string;
  position: number;
  name: string;
  aliases: string[];
  sets: number | null;
  rep_min: number | null;
  rep_max: number | null;
  rep_note: string | null;
  substitutions: string[];
  notes: string | null;
  step: number | null;
  step_unit: string | null;
  step_text: string | null;
  per_side: boolean;
  assisted: boolean;
  active: boolean;
};

export type TargetRow = {
  id: string;
  exercise_id: string;
  exercise_name: string | null;
  as_of: string;
  best_weight: number | null;
  unit: string | null;
  best_reps: number | null;
  next_weight: number | null;
  next_reps_text: string | null;
  source: string | null;
};

export type WorkoutInput = {
  date: string;
  session_type: SessionKind;
  status: "done" | "skipped" | "moved";
  duration_min?: number | null;
  notes?: string | null;
  raw_text?: string | null;
  planned_type?: string | null;
  sets: Array<{ exercise_name: string; set_no?: number; weight: number | null; unit?: "lb" | "kg" | null; reps: number | null; is_warmup?: boolean }>;
};

export type PerExercise = {
  name: string; // program slot, or what was typed when nothing matched
  done_as: string; // what was logged
  matched: boolean;
  sets_done: string;
  best: string | null;
  next_target: string;
  flag: Flag | "not in program";
};

function fail(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

export async function loadProgram(db: Db, userId: string): Promise<Exercise[]> {
  const { data, error } = await db
    .from("exercises")
    .select("*")
    .eq("user_id", userId)
    .order("session_type")
    .order("position");
  fail(error, "exercises");
  return (data ?? []) as Exercise[];
}

/** Latest target per (exercise, version done), plus the history for sparklines. */
export async function loadTargets(db: Db, userId: string): Promise<{ latest: TargetRow[]; history: TargetRow[] }> {
  const { data, error } = await db
    .from("exercise_targets")
    .select("*")
    .eq("user_id", userId)
    .order("as_of", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(2000);
  fail(error, "targets");
  const history = (data ?? []) as TargetRow[];
  const seen = new Set<string>();
  const latest: TargetRow[] = [];
  for (const t of history) {
    const key = `${t.exercise_id}|${normName(t.exercise_name ?? "")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    latest.push(t);
  }
  return { latest, history };
}

export type WeekWorkout = {
  id: string;
  date: string;
  session_type: string;
  status: string;
  notes: string | null;
  set_count: number;
};

export async function weekWorkouts(db: Db, userId: string, start: string): Promise<WeekWorkout[]> {
  const { data, error } = await db
    .from("workouts")
    .select("id, date, session_type, status, notes, workout_sets(count)")
    .eq("user_id", userId)
    .gte("date", start)
    .lte("date", addDays(start, 6))
    .order("date")
    .order("created_at");
  fail(error, "workouts");
  return (data ?? []).map((w) => ({
    id: w.id,
    date: w.date,
    session_type: w.session_type,
    status: w.status,
    notes: w.notes,
    set_count: (w.workout_sets as unknown as Array<{ count: number }>)?.[0]?.count ?? 0,
  }));
}

/** Earlier sessions of the same lift and version, newest first (for the miss streak). */
async function pastSessions(db: Db, userId: string, exerciseId: string, doneAs: string, before: string, skip: string) {
  const { data, error } = await db
    .from("workout_sets")
    .select("workout_id, exercise_name, set_no, weight, unit, reps, is_warmup, workouts!inner(date, status)")
    .eq("user_id", userId)
    .eq("exercise_id", exerciseId)
    .neq("workout_id", skip)
    .lte("workouts.date", before)
    .order("set_no")
    .limit(300);
  fail(error, "past sets");
  const byWorkout = new Map<string, { date: string; sets: SetLog[] }>();
  for (const r of data ?? []) {
    if (normName(r.exercise_name) !== normName(doneAs)) continue;
    const w = r.workouts as unknown as { date: string };
    const entry = byWorkout.get(r.workout_id) ?? { date: w.date, sets: [] };
    entry.sets.push({ weight: r.weight, unit: r.unit, reps: r.reps, is_warmup: r.is_warmup });
    byWorkout.set(r.workout_id, entry);
  }
  return [...byWorkout.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3) as PastSession[];
}

/** Save a session with its sets, match lifts to the program, compute and store next targets. */
export async function logWorkout(
  db: Db,
  userId: string,
  input: WorkoutInput,
  messageId: string | null = null,
): Promise<{ workout_id: string; per_exercise: PerExercise[] }> {
  const program = await loadProgram(db, userId);
  const { data: workout, error } = await db
    .from("workouts")
    .insert({
      user_id: userId,
      date: input.date,
      session_type: input.session_type,
      planned_type: input.planned_type ?? null,
      status: input.status,
      duration_min: input.duration_min ?? null,
      notes: input.notes ?? null,
      raw_text: input.raw_text ?? null,
      message_id: messageId,
    })
    .select("id")
    .single();
  fail(error, "save workout");
  if (!workout) throw new Error("save workout: no row");
  if (input.status !== "done" || !input.sets.length) return { workout_id: workout.id, per_exercise: [] };

  // Group sets by lift as logged, keeping the order they were done in.
  const groups = new Map<string, { doneAs: string; exercise: Exercise | null; sets: WorkoutInput["sets"] }>();
  for (const s of input.sets) {
    const key = normName(s.exercise_name);
    if (!groups.has(key)) {
      const m = matchExercise(s.exercise_name, program, input.session_type);
      groups.set(key, { doneAs: s.exercise_name.trim(), exercise: m?.exercise ?? null, sets: [] });
    }
    groups.get(key)!.sets.push(s);
  }

  const rows = [...groups.values()].flatMap((g) =>
    g.sets.map((s, i) => ({
      user_id: userId,
      workout_id: workout.id,
      exercise_id: g.exercise?.id ?? null,
      exercise_name: g.doneAs,
      set_no: s.set_no ?? i + 1,
      weight: s.weight,
      unit: s.unit ?? "lb",
      reps: s.reps,
      is_warmup: s.is_warmup ?? false,
    })),
  );
  const ins = await db.from("workout_sets").insert(rows);
  fail(ins.error, "save sets");

  const per: PerExercise[] = [];
  const targets: Record<string, unknown>[] = [];
  for (const g of groups.values()) {
    const sets: SetLog[] = g.sets.map((s) => ({ weight: s.weight, unit: s.unit ?? "lb", reps: s.reps, is_warmup: s.is_warmup }));
    if (!g.exercise) {
      const t = nextTarget({ sets: null, rep_min: null, rep_max: null, step: null, step_unit: null }, sets);
      per.push({ name: g.doneAs, done_as: g.doneAs, matched: false, sets_done: t.sets_done, best: null, next_target: "-", flag: "not in program" });
      continue;
    }
    const prev = await pastSessions(db, userId, g.exercise.id, g.doneAs, input.date, workout.id);
    const t = nextTarget(g.exercise, sets, prev);
    per.push({
      name: g.exercise.name,
      done_as: g.doneAs,
      matched: true,
      sets_done: t.sets_done,
      best: t.best ? `${t.best.weight} x ${t.best.reps}` : null,
      next_target: t.next_reps_text,
      flag: t.flag,
    });
    if (t.best)
      targets.push({
        user_id: userId,
        exercise_id: g.exercise.id,
        exercise_name: g.doneAs,
        as_of: input.date,
        best_weight: t.best.weight,
        unit: t.best.unit,
        best_reps: t.best.reps,
        next_weight: t.next_weight,
        next_reps_text: t.next_reps_text,
        source: "log",
        workout_id: workout.id,
      });
  }
  if (targets.length) {
    const tIns = await db.from("exercise_targets").insert(targets);
    fail(tIns.error, "save targets");
  }
  return { workout_id: workout.id, per_exercise: per };
}

export type DayState = "done" | "skipped" | "moved" | "upcoming" | "missed" | "rest";

export type TrainDay = { date: string; planned: string; state: DayState; workouts: WeekWorkout[] };

/** Sun-Sat with the planned session (settings.schedule) and what was logged. */
export function trainDays(start: string, today: string, schedule: Record<string, string | undefined>, workouts: WeekWorkout[]): TrainDay[] {
  return weekDays(start).map((date) => {
    const planned = schedule[weekdayKey(date)] ?? "rest";
    const ws = workouts.filter((w) => w.date === date);
    const state: DayState = ws.some((w) => w.status === "done")
      ? "done"
      : ws.some((w) => w.status === "skipped")
        ? "skipped"
        : ws.some((w) => w.status === "moved")
          ? "moved"
          : planned === "rest"
            ? "rest"
            : date >= today
              ? "upcoming"
              : "missed";
    return { date, planned, state, workouts: ws };
  });
}

/**
 * Wrap: for each lift done in the week, the next target from its last session that week.
 * Stored as source 'wrap', dated the next Sunday so it is the newest number going into next week.
 */
export async function wrapTargets(
  db: Db,
  userId: string,
  start: string,
): Promise<Array<{ name: string; done_as: string; best: string; next: string; up: boolean }>> {
  const program = await loadProgram(db, userId);
  const { data, error } = await db
    .from("workout_sets")
    .select("workout_id, exercise_id, exercise_name, set_no, weight, unit, reps, is_warmup, workouts!inner(date, status)")
    .eq("user_id", userId)
    .not("exercise_id", "is", null)
    .gte("workouts.date", start)
    .lte("workouts.date", addDays(start, 6))
    .eq("workouts.status", "done")
    .order("set_no");
  fail(error, "week sets");

  // 1) Group sets into sessions per lift and version. 2) Keep the latest session of each.
  type Group = { exercise_id: string; done_as: string; date: string; workout_id: string; sets: SetLog[] };
  const sessions = new Map<string, Group>();
  for (const r of data ?? []) {
    const w = r.workouts as unknown as { date: string };
    const key = `${r.exercise_id}|${normName(r.exercise_name)}|${r.workout_id}`;
    if (!sessions.has(key))
      sessions.set(key, { exercise_id: r.exercise_id as string, done_as: r.exercise_name, date: w.date, workout_id: r.workout_id, sets: [] });
    sessions.get(key)!.sets.push({ weight: r.weight, unit: r.unit, reps: r.reps, is_warmup: r.is_warmup });
  }
  const last = new Map<string, Group>();
  for (const g of sessions.values()) {
    const lift = `${g.exercise_id}|${normName(g.done_as)}`;
    const cur = last.get(lift);
    if (!cur || g.date > cur.date) last.set(lift, g);
  }

  const out: Array<{ name: string; done_as: string; best: string; next: string; up: boolean }> = [];
  const rows: Record<string, unknown>[] = [];
  for (const l of last.values()) {
    const ex = program.find((e) => e.id === l.exercise_id);
    if (!ex) continue;
    const prev = await pastSessions(db, userId, ex.id, l.done_as, l.date, l.workout_id);
    const t = nextTarget(ex, l.sets, prev);
    if (!t.best) continue;
    out.push({ name: ex.name, done_as: l.done_as, best: `${t.best.weight} x ${t.best.reps}`, next: t.next_reps_text, up: t.flag === "up" });
    rows.push({
      user_id: userId,
      exercise_id: ex.id,
      exercise_name: l.done_as,
      as_of: addDays(start, 7),
      best_weight: t.best.weight,
      unit: t.best.unit,
      best_reps: t.best.reps,
      next_weight: t.next_weight,
      next_reps_text: t.next_reps_text,
      source: "wrap",
    });
  }
  if (rows.length) {
    // Re-running a wrap replaces its own numbers instead of stacking them.
    await db.from("exercise_targets").delete().eq("user_id", userId).eq("source", "wrap").eq("as_of", addDays(start, 7));
    const ins = await db.from("exercise_targets").insert(rows);
    fail(ins.error, "wrap targets");
  }
  return out;
}
