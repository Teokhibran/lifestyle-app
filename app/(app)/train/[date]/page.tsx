import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteWorkout, SessionActions } from "@/components/SessionActions";
import { LiveSession, type LiveExercise } from "@/components/train/LiveSession";
import { ScreenshotButton } from "@/components/train/ScreenshotButton";
import { liftLevels } from "@/lib/server/lift-levels";
import { cap } from "@/components/WeekStrip";
import { dayLabel, isIsoDate, todayIn, weekdayKey, weekStart } from "@/lib/dates";
import { setsText, type SetLog } from "@/lib/progression";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";
import { loadProgram, loadTargets } from "@/lib/server/training";

export const metadata = { title: "Session" };

type LoggedSet = SetLog & { exercise_name: string; set_no: number; exercise_id: string | null };

export default async function SessionPage({ params }: PageProps<"/train/[date]">) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const [program, targets, levels, { data: logged, error }] = await Promise.all([
    loadProgram(supabase, userId),
    loadTargets(supabase, userId),
    liftLevels(supabase, userId),
    supabase
      .from("workouts")
      .select("id, session_type, status, notes, workout_sets(exercise_name, exercise_id, set_no, weight, unit, reps, is_warmup)")
      .eq("user_id", userId)
      .eq("date", date)
      .order("created_at"),
  ]);
  if (error) throw new Error(error.message);

  const planned = settings.schedule?.[weekdayKey(date)] ?? "rest";
  const workouts = logged ?? [];
  const type = workouts.find((w) => w.status === "done")?.session_type ?? (planned === "rest" ? "rest" : planned);
  const exercises = program.filter((e) => e.session_type === type && e.active);
  const latest = (id: string) => targets.latest.filter((t) => t.exercise_id === id);
  const today = todayIn(settings.timezone);
  const live: LiveExercise[] = exercises.map((e) => {
    const t = latest(e.id).find((x) => !x.exercise_name || x.exercise_name === e.name) ?? latest(e.id)[0];
    const up = t?.next_weight != null && t.best_weight != null && (e.assisted ? t.next_weight < t.best_weight : t.next_weight > t.best_weight);
    return {
      id: e.id,
      name: e.name,
      sets: e.sets,
      rep_min: e.rep_min,
      rep_max: e.rep_max,
      rep_note: e.rep_note,
      step: e.step,
      per_side: e.per_side,
      assisted: e.assisted,
      level: levels.get(e.id) ?? 1,
      target: t ? { weight: t.next_weight ?? t.best_weight, reps: up ? e.rep_min : (t.best_reps ?? e.rep_min), text: t.next_reps_text } : null,
    };
  });
  const canLog = type !== "rest" && date <= today && live.length > 0 && !workouts.some((w) => w.status === "done");

  return (
    <section className="flex flex-col gap-4 px-4 pt-2">
      <Link href={`/train?week=${weekStart(date)}`} className="-ml-1 flex min-h-11 items-center self-start px-1 text-link">
        ‹ Train
      </Link>
      <h1 className="text-2xl">
        {dayLabel(date)} · {type === "rest" ? "Rest" : cap(type)}
      </h1>
      {planned !== "rest" && type !== planned && <p className="-mt-3 text-sm text-muted">Planned: {cap(planned)}</p>}

      {workouts.map((w) => {
        const sets = ((w.workout_sets ?? []) as LoggedSet[]).sort((a, b) => a.set_no - b.set_no);
        const byLift = sets.reduce<Record<string, LoggedSet[]>>((m, s) => ((m[s.exercise_name] ??= []).push(s), m), {});
        return (
          <div key={w.id} className="flex flex-col gap-2 card p-4">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold">
                {cap(w.session_type)} · {w.status}
              </span>
            </div>
            {w.notes && <p className="text-sm text-muted">{w.notes}</p>}
            {Object.keys(byLift).length > 0 && (
              <table className="w-full text-sm">
                <tbody>
                  {Object.entries(byLift).map(([name, ss]) => (
                    <tr key={name} className="border-t border-line">
                      <td className="py-1.5 pr-2">{name}</td>
                      <td className="py-1.5 text-right tabular-nums">{setsText(ss)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <DeleteWorkout workoutId={w.id} />
          </div>
        );
      })}

      {date <= today && <ScreenshotButton date={date} today={today} className={canLog || workouts.length ? "btn-secondary" : "btn-primary bg-train text-white"} />}
      {canLog && <LiveSession date={date} sessionType={type} exercises={live} />}

      {exercises.length > 0 && (
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Plan</h2>
          <ul className="divide-y divide-line card">
            {exercises.map((e) => {
              const ts = latest(e.id);
              return (
                <li key={e.id} className="flex flex-col gap-0.5 px-3 py-2">
                  <span className="flex justify-between gap-3">
                    <span>
                      {e.name} <span className="num text-xs text-link">Lv {levels.get(e.id) ?? 1}</span>
                    </span>
                    <span className="shrink-0 text-sm text-muted">
                      {e.sets} x {e.rep_min}-{e.rep_max}
                      {e.rep_note ? ` ${e.rep_note}` : ""}
                    </span>
                  </span>
                  {ts.map((t) => (
                    <span key={t.id} className="text-sm">
                      {t.exercise_name && t.exercise_name !== e.name ? <span className="text-muted">{t.exercise_name}: </span> : null}
                      {t.best_weight != null && (
                        <span className="text-muted">
                          {t.best_weight} x {t.best_reps} ·{" "}
                        </span>
                      )}
                      <span className="text-link">{t.next_reps_text ?? (t.next_weight != null ? `${t.next_weight}` : "-")}</span>
                    </span>
                  ))}
                  {e.substitutions.length > 0 && <span className="text-xs text-muted">or {e.substitutions.join(", ")}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <SessionActions
        date={date}
        sessionType={type === "rest" ? null : type}
        isFuture={date > today}
        exercises={program.filter((e) => e.active).map((e) => ({ name: e.name, session_type: e.session_type }))}
      />
    </section>
  );
}
