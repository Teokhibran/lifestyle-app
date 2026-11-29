import Link from "next/link";
import { Screen } from "@/components/Screen";
import { STATE_LABEL, WeekStrip, cap } from "@/components/WeekStrip";
import { addDays, dayLabel, isIsoDate, todayIn, weekLabel, weekStart } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { STAT_HELP } from "@/lib/game/stats";
import { requireSession } from "@/lib/server/session";
import { loadProgram, loadTargets, trainDays, weekWorkouts } from "@/lib/server/training";

export const metadata = { title: "Train" };

export default async function TrainPage({ searchParams }: PageProps<"/train">) {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const param = (await searchParams).week;
  const start = weekStart(typeof param === "string" && isIsoDate(param) ? param : today);
  const [workouts, program, targets] = await Promise.all([
    weekWorkouts(supabase, userId, start),
    loadProgram(supabase, userId),
    loadTargets(supabase, userId),
  ]);
  const days = trainDays(start, today, settings.schedule ?? {}, workouts);
  const { data: gs } = await supabase.from("game_state").select("stats").eq("user_id", userId).maybeSingle();
  const str = (gs?.stats as { str?: number } | null)?.str ?? 0;
  const done = days.filter((d) => d.state === "done").length;
  const planned = days.filter((d) => d.planned !== "rest").length;

  // The day to feature: today if it's in this week, else the first planned day.
  const focus = days.find((d) => d.date === today) ?? days.find((d) => d.planned !== "rest") ?? days[0];
  const focusType = focus.workouts.find((w) => w.status === "done")?.session_type ?? focus.planned;
  const exercises = program.filter((e) => e.session_type === focusType && e.active);
  const next = (id: string) => targets.latest.find((t) => t.exercise_id === id);

  return (
    <Screen title="Train">
      <div className="flex items-center gap-2">
        <Link
          href={`/train?week=${addDays(start, -7)}`}
          aria-label="Previous week"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-card text-lg text-muted"
        >
          ‹
        </Link>
        <div className="flex-1 text-center">
          <div className="num text-lg font-bold">{weekLabel(start)}</div>
          <div className="text-xs text-muted">
            {done} of {planned} sessions done
          </div>
        </div>
        <Link
          href={`/train?week=${addDays(start, 7)}`}
          aria-label="Next week"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-card text-lg text-muted"
        >
          ›
        </Link>
      </div>

      <div className="card flex items-center gap-3 p-3.5">
        <span className="tile bg-train-tint num text-train-ink">STR</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between">
            <span className="font-black">Strength {str}</span>
            <span className="text-xs text-muted">of 100</span>
          </div>
          <div className="my-1 h-2.5 overflow-hidden rounded-full bg-track">
            <div className="h-full rounded-full bg-train" style={{ width: `${str}%` }} />
          </div>
          <p className="text-xs text-muted">{STAT_HELP.str}</p>
        </div>
      </div>

      <WeekStrip days={days} today={today} />

      <Link href={`/train/${focus.date}`} className={`card flex flex-col gap-2 p-4 ${focus.date === today && focusType !== "rest" ? "border-train" : ""}`}>
        <span className="flex items-baseline justify-between">
          <span className="num text-lg font-semibold">
            {focus.date === today ? "Today" : dayLabel(focus.date)} · {focusType === "rest" ? "Rest" : cap(focusType)}
          </span>
          <span className="text-sm text-muted">{STATE_LABEL[focus.state]}</span>
        </span>
        {exercises.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {exercises.map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span className="truncate">{e.name}</span>
                <span className="num shrink-0 text-muted">{next(e.id)?.next_reps_text ?? `${e.sets} x ${e.rep_min}-${e.rep_max}`}</span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-sm text-muted">{focusType === "rest" ? "Rest day." : "No exercises in the program for this session."}</span>
        )}
        <span className={`btn-primary mt-1 flex items-center justify-center ${focusType === "rest" ? "bg-card-2 text-foreground" : "bg-train text-white"}`}>
          {focus.state === "done" ? "Open session" : focusType === "rest" ? "Open day" : "Start · log session"}
        </span>
      </Link>

      <Link href="/progress" className="btn-secondary flex items-center justify-center">
        Progress charts
      </Link>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/train/numbers" className="btn-secondary flex items-center justify-center">
          Lifts
        </Link>
        <Link href="/settings/program" className="btn-secondary flex items-center justify-center">
          Program
        </Link>
      </div>
    </Screen>
  );
}
