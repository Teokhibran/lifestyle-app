import { Dumbbell, Settings as Gear, Swords, Utensils } from "lucide-react";
import Link from "next/link";
import { HeroCard } from "@/components/home/HeroCard";
import { QuestCard } from "@/components/home/QuestCard";
import { Rings } from "@/components/home/Rings";
import { cap } from "@/components/WeekStrip";
import { dayLabel, todayIn, weekdayKey, weekStart } from "@/lib/dates";
import { fmt } from "@/lib/format";
import { kcalRange } from "@/lib/game/levels";
import { hourIn, nextMeal, share } from "@/lib/home";
import { getDay, getSettings } from "@/lib/server/data";
import { loadPlan } from "@/lib/server/planning";
import { requireSession } from "@/lib/server/session";
import { loadProgram, loadTargets, trainDays, weekWorkouts } from "@/lib/server/training";

export const metadata = { title: "Home" };

const MEAL_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" } as const;

// Home (HQ), docs/06. Real data: rings, next meal, today's session. Game parts (level, quests' XP,
// boss) are placeholders until Phase 8 and 12.
export default async function HomePage() {
  const { supabase, userId, email } = await requireSession();
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const start = weekStart(today);
  const [day, workouts, program, targets, plan] = await Promise.all([
    getDay(supabase, userId, today),
    weekWorkouts(supabase, userId, start),
    loadProgram(supabase, userId),
    loadTargets(supabase, userId),
    loadPlan(supabase, userId, start),
  ]);

  const name = settings.display_name?.trim() || cap(email.split("@")[0].split(/[._+-]/)[0]);
  const t = day.totals;
  const kcalTarget = settings.kcal;
  const range = kcalTarget ? kcalRange(kcalTarget) : null;
  const own = day.entries.filter((e) => e.user_id === userId);

  // Training today.
  const days = trainDays(start, today, settings.schedule ?? {}, workouts);
  const todayTrain = days.find((d) => d.date === today)!;
  const planned = todayTrain.planned;
  const isRest = planned === "rest";
  const trainedToday = todayTrain.state === "done";
  const exercises = program.filter((e) => e.session_type === planned && e.active);
  const first = exercises[0];
  const firstTarget = first ? targets.latest.find((x) => x.exercise_id === first.id) : undefined;

  // Next meal: the next unlogged main meal; a recipe from this week's plan as the idea.
  const meal = nextMeal(own, hourIn(settings.timezone));
  const cookToday = plan?.cooking?.find((r) => r.cook_day === weekdayKey(today));
  const idea = meal && meal !== "breakfast" ? (cookToday ?? plan?.cooking?.[0]) : undefined;

  const weighDay = settings.reminders?.weigh_in?.day === weekdayKey(today);
  const kcalOver = range != null && t.kcal != null && t.kcal > range.high;
  const kcalIn = range != null && t.kcal != null && t.kcal >= range.low && t.kcal <= range.high;

  return (
    <section className="flex flex-col gap-3 px-4 pt-4">
      <div className="flex items-center justify-between">
        <span className="num text-sm text-muted">{dayLabel(today)}</span>
        <Link href="/settings" aria-label="Settings" className="-mr-2 flex min-h-11 min-w-11 items-center justify-center text-muted">
          <Gear className="h-[22px] w-[22px]" aria-hidden />
        </Link>
      </div>
      <h1 className="sr-only">Home</h1>

      <HeroCard name={name} />

      <div className="grid grid-cols-3 gap-2" aria-label="Streaks (start with the game update)">
        {[
          ["log streak", "text-kcal"],
          ["protein streak", "text-protein"],
          ["training streak", "text-train"],
        ].map(([label, color]) => (
          <div key={label} className="card px-2 py-2.5 text-center">
            <div className={`num text-[22px] font-bold ${color}`}>–</div>
            <div className="text-[11px] text-muted">{label}</div>
          </div>
        ))}
      </div>

      <Link href="/today" aria-label="Today's details" className="card flex items-center gap-4 p-4">
        <Rings
          label={`Today: ${fmt(t.kcal)} of ${fmt(kcalTarget)} kcal, ${fmt(t.protein_g)} of ${fmt(settings.protein_g)} g protein, training ${isRest ? "rest day" : trainedToday ? "done" : "not done yet"}`}
          rings={[
            { label: "kcal", share: share(t.kcal, kcalTarget), color: "var(--kcal)", over: kcalOver },
            { label: "protein", share: share(t.protein_g, settings.protein_g), color: "var(--protein)" },
            { label: "training", share: isRest || trainedToday ? 1 : 0, color: isRest ? "var(--water)" : "var(--train)" },
          ]}
        />
        <div className="flex min-w-0 flex-col gap-2.5">
          <div>
            <div className={`num text-xl font-bold ${kcalOver ? "text-danger" : "text-kcal"}`}>
              {fmt(t.kcal ?? 0)}
              <span className="text-sm font-medium text-muted"> / {fmt(kcalTarget)}</span>
            </div>
            <div className="text-xs text-muted">kcal{range ? ` · range ${fmt(range.low)}-${fmt(range.high)}` : ""}</div>
          </div>
          <div>
            <div className="num text-xl font-bold text-protein">
              {fmt(t.protein_g ?? 0)}
              <span className="text-sm font-medium text-muted"> / {fmt(settings.protein_g)} g</span>
            </div>
            <div className="text-xs text-muted">protein</div>
          </div>
          <div>
            <div className={`num text-xl font-bold ${isRest ? "text-water" : "text-train"}`}>
              {isRest ? "Rest" : trainedToday ? "Done" : cap(planned)}
            </div>
            <div className="text-xs text-muted">{isRest ? "rest day" : trainedToday ? "training" : "training today"}</div>
          </div>
        </div>
      </Link>

      <div className="flex items-baseline justify-between px-0.5 pt-1">
        <h2 className="text-base font-semibold">Daily quests</h2>
        <span className="text-xs text-muted">XP starts with the game update</span>
      </div>
      {settings.protein_g ? (
        <QuestCard
          title={`Hit ${fmt(settings.protein_g)} g protein`}
          detail={`${fmt(t.protein_g ?? 0)} / ${fmt(settings.protein_g)} g`}
          share={share(t.protein_g, settings.protein_g)}
          xp={40}
          color="var(--protein)"
        />
      ) : null}
      {range ? (
        <QuestCard
          title={`Stay in range (${fmt(range.low)}-${fmt(range.high)} kcal)`}
          detail={kcalOver ? `${fmt(t.kcal)} kcal, over the range` : `${fmt(t.kcal ?? 0)} kcal so far`}
          share={kcalIn ? 1 : kcalOver ? 0 : share(t.kcal, range.low)}
          xp={40}
          color="var(--kcal)"
        />
      ) : null}
      {!isRest ? (
        <QuestCard
          title={`Finish ${cap(planned)} day`}
          detail={exercises.length ? `${exercises.length} exercises` : "No exercises in the program"}
          share={trainedToday ? 1 : 0}
          xp={80}
          color="var(--train)"
        />
      ) : weighDay ? (
        <QuestCard
          title="Weigh in"
          detail={day.weight.kg != null ? `${fmt(day.weight.kg, 1)} kg` : "Tap + then Weigh-in"}
          share={day.weight.kg != null ? 1 : 0}
          xp={15}
          color="var(--water)"
        />
      ) : null}

      <h2 className="px-0.5 pt-1 text-base font-semibold">Next up</h2>
      {meal ? (
        <div className="card flex items-center gap-3 p-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] bg-[color-mix(in_srgb,var(--kcal)_20%,transparent)]">
            <Utensils className="h-7 w-7 text-kcal" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted">{MEAL_LABEL[meal]}{idea ? " · from this week's plan" : ""}</div>
            <div className="num truncate text-[15px] font-semibold">{idea ? idea.name : `Log ${meal}`}</div>
            {idea && (idea.kcal_per != null || idea.protein_per != null) && (
              <div className="text-xs text-muted">
                {fmt(idea.kcal_per)} kcal · {fmt(idea.protein_per)} g
              </div>
            )}
          </div>
          <Link href="/log" className="btn-primary flex shrink-0 items-center bg-protein text-[#0B0D1A]">
            Log
          </Link>
        </div>
      ) : (
        <p className="card p-4 text-sm text-muted">All main meals logged today.</p>
      )}
      {!isRest && (
        <div className="card flex items-center gap-3 p-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] bg-[color-mix(in_srgb,var(--train)_20%,transparent)]">
            <Dumbbell className="h-7 w-7 text-train" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted">{trainedToday ? "Done today" : "Today"}</div>
            <div className="num text-[15px] font-semibold">{cap(planned)}</div>
            <div className="truncate text-xs text-muted">
              {first ? `${first.name} ${firstTarget?.next_reps_text ?? `${first.sets ?? ""} x ${first.rep_min ?? ""}-${first.rep_max ?? ""}`}` : `${exercises.length} exercises`}
            </div>
          </div>
          <Link href={`/train/${today}`} className="btn-primary flex shrink-0 items-center bg-train text-white">
            {trainedToday ? "Open" : "Start"}
          </Link>
        </div>
      )}

      <div className="card flex items-center gap-3 p-4 opacity-80">
        <Swords className="h-6 w-6 shrink-0 text-train" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted">Weekly boss</div>
          <div className="num font-semibold">Arrives with the game update</div>
          <div className="text-xs text-muted">You both fight it with training, protein, calories, budget and weigh-ins.</div>
        </div>
      </div>

      <div className="flex gap-2 pb-2">
        <Link href="/today" className="btn-secondary flex flex-1 items-center justify-center">
          Today
        </Link>
        <Link href="/progress" className="btn-secondary flex flex-1 items-center justify-center">
          Progress
        </Link>
      </div>
    </section>
  );
}
