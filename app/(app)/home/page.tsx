import { Beef, Coins, Dumbbell, Flame, Scale, Swords, Target, Utensils } from "lucide-react";
import Link from "next/link";
import { Bar } from "@/components/home/Bar";
import { HeroCard } from "@/components/home/HeroCard";
import { QuestCard } from "@/components/home/QuestCard";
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

// Home (HQ), docs/06 look B.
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

  const days = trainDays(start, today, settings.schedule ?? {}, workouts);
  const todayTrain = days.find((d) => d.date === today)!;
  const planned = todayTrain.planned;
  const isRest = planned === "rest";
  const trainedToday = todayTrain.state === "done";
  const exercises = program.filter((e) => e.session_type === planned && e.active);
  const first = exercises[0];
  const firstTarget = first ? targets.latest.find((x) => x.exercise_id === first.id) : undefined;

  const meal = nextMeal(own, hourIn(settings.timezone));
  const cookToday = plan?.cooking?.find((r) => r.cook_day === weekdayKey(today));
  const idea = meal && meal !== "breakfast" ? (cookToday ?? plan?.cooking?.[0]) : undefined;

  const weighDay = settings.reminders?.weigh_in?.day === weekdayKey(today);
  const kcalOver = range != null && t.kcal != null && t.kcal > range.high;
  const kcalIn = range != null && t.kcal != null && t.kcal >= range.low && t.kcal <= range.high;

  return (
    <section className="flex flex-col gap-3.5 px-4 pt-4">
      <h1 className="sr-only">Home</h1>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="num flex items-center gap-1 text-kcal-ink" aria-label="Log streak">
            <Flame className="h-5 w-5" strokeWidth={2.5} aria-hidden />–
          </span>
          <span className="num flex items-center gap-1 text-gold-ink" aria-label="Coins">
            <Coins className="h-5 w-5" strokeWidth={2.5} aria-hidden />0
          </span>
        </div>
        <span className="text-[13px] text-muted">{dayLabel(today)}</span>
      </div>

      <HeroCard name={name} href="/settings" />

      <Link href="/today" aria-label="Today's details" className="card press flex flex-col gap-3 p-4">
        <span className="text-lg font-black">Today</span>
        <Bar
          label="Calories"
          value={`${fmt(t.kcal ?? 0)} / ${fmt(kcalTarget)}`}
          share={share(t.kcal, kcalTarget)}
          fill="var(--kcal)"
          ink="var(--kcal-ink)"
          over={kcalOver}
        />
        <Bar
          label="Protein"
          value={`${fmt(t.protein_g ?? 0)} / ${fmt(settings.protein_g)} g`}
          share={share(t.protein_g, settings.protein_g)}
          fill="var(--protein)"
          ink="var(--protein-ink)"
        />
        <Bar
          label="Training"
          value={isRest ? "Rest day" : trainedToday ? `${cap(planned)} done` : `${cap(planned)} to do`}
          share={isRest || trainedToday ? 1 : 0}
          fill={isRest ? "var(--water)" : "var(--train)"}
          ink={isRest ? "var(--water-ink)" : "var(--train-ink)"}
        />
      </Link>

      <div className="flex items-baseline justify-between">
        <h2 className="text-lg">Daily quests</h2>
        <span className="text-[13px] text-muted">XP starts with the game update</span>
      </div>
      {settings.protein_g ? (
        <QuestCard
          title={`Hit ${fmt(settings.protein_g)} g protein`}
          share={share(t.protein_g, settings.protein_g)}
          xp={40}
          Icon={Beef}
          t="protein"
        />
      ) : null}
      {range ? (
        <QuestCard
          title={`Stay in range (${fmt(range.low)}-${fmt(range.high)})`}
          detail={kcalOver ? `${fmt(t.kcal)} kcal, over the range` : undefined}
          share={kcalIn ? 1 : kcalOver ? 0 : share(t.kcal, range.low)}
          xp={40}
          Icon={Target}
          t="kcal"
        />
      ) : null}
      {!isRest ? (
        <QuestCard title={`Finish ${cap(planned)} day`} share={trainedToday ? 1 : 0} xp={80} Icon={Dumbbell} t="train" />
      ) : weighDay ? (
        <QuestCard title="Weigh in" share={day.weight.kg != null ? 1 : 0} xp={15} Icon={Scale} t="water" />
      ) : null}

      <h2 className="text-lg">Next up</h2>
      {meal ? (
        <div className="card flex items-center gap-3 p-4">
          <div className="tile bg-kcal-tint">
            <Utensils className="h-6 w-6 text-kcal-ink" strokeWidth={2.5} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-muted">
              {MEAL_LABEL[meal]}
              {idea ? " · from this week's plan" : ""}
            </div>
            <div className="truncate text-[17px] font-black">{idea ? idea.name : `Log ${meal}`}</div>
            {idea && (idea.kcal_per != null || idea.protein_per != null) && (
              <div className="text-[13px] text-muted">
                {fmt(idea.kcal_per)} kcal · {fmt(idea.protein_per)} g
              </div>
            )}
          </div>
          <Link href="/log" className="btn-primary flex shrink-0 items-center bg-protein text-[#052E16]">
            Log
          </Link>
        </div>
      ) : (
        <p className="card card-done p-4 text-muted">All main meals logged today.</p>
      )}
      {!isRest && (
        <div className="card flex items-center gap-3 p-4">
          <div className="tile bg-train-tint">
            <Dumbbell className="h-6 w-6 text-train-ink" strokeWidth={2.5} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-muted">{trainedToday ? "Done today" : "Today"}</div>
            <div className="text-[17px] font-black">{cap(planned)} day</div>
            <div className="truncate text-[13px] text-muted">
              {first
                ? `${first.name} ${firstTarget?.next_reps_text ?? `${first.sets ?? ""} x ${first.rep_min ?? ""}-${first.rep_max ?? ""}`}`
                : `${exercises.length} exercises`}
            </div>
          </div>
          <Link href={`/train/${today}`} className="btn-primary flex shrink-0 items-center bg-train text-white">
            {trainedToday ? "Open" : "Start"}
          </Link>
        </div>
      )}

      <div className="card card-boss flex items-center gap-3 p-4">
        <div className="tile bg-kcal-tint">
          <Swords className="h-6 w-6 text-kcal-ink" strokeWidth={2.5} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-muted">Team boss</div>
          <div className="text-[17px] font-black">Arrives with the game update</div>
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
