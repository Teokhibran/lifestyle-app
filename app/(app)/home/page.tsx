import { Beef, CalendarCheck, Coins, Dumbbell, Flame, Gift, Leaf, Scale, Shield, Swords, Target, Utensils } from "lucide-react";
import Link from "next/link";
import { Bar } from "@/components/home/Bar";
import { DayReport } from "@/components/game/DayReport";
import { LevelUp } from "@/components/game/LevelUp";
import { PartnerChip } from "@/components/game/PartnerChip";
import { HeroCard } from "@/components/home/HeroCard";
import { AteItButton } from "@/components/plan/AteItButton";
import type { AvatarLook } from "@/components/home/Avatar";
import { QuestCard, type Tone } from "@/components/home/QuestCard";
import { cap } from "@/components/WeekStrip";
import { dayLabel, todayIn, weekdayKey, weekStart } from "@/lib/dates";
import { fmt } from "@/lib/format";
import { loadGameHome } from "@/lib/game/home";
import { kcalRange } from "@/lib/game/levels";
import { displayName, hourIn, nextMeal, share } from "@/lib/home";
import { getDay, getSettings } from "@/lib/server/data";
import { loadPlan } from "@/lib/server/planning";
import { requireSession } from "@/lib/server/session";
import { loadProgram, loadTargets, trainDays, weekWorkouts } from "@/lib/server/training";

export const metadata = { title: "Home" };

const MEAL_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" } as const;
const QUEST_LOOK: Record<string, { Icon: typeof Beef; t: Tone }> = {
  protein: { Icon: Beef, t: "protein" },
  kcal: { Icon: Target, t: "kcal" },
  session: { Icon: Dumbbell, t: "train" },
  weigh_in: { Icon: Scale, t: "water" },
  meals: { Icon: CalendarCheck, t: "accent" },
  fiber: { Icon: Leaf, t: "protein" },
};

// Home (HQ), docs/06 look B.
export default async function HomePage() {
  const session = await requireSession();
  const { supabase, userId, email } = session;
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const start = weekStart(today);
  const [game, day, workouts, program, targets, plan, todaySlots, leftovers] = await Promise.all([
    loadGameHome(session),
    getDay(supabase, userId, today),
    weekWorkouts(supabase, userId, start),
    loadProgram(supabase, userId),
    loadTargets(supabase, userId),
    loadPlan(supabase, userId, start),
    supabase.from("meal_plan_slots").select("id, slot, kind, recipe_id, servings, label, est, eaten_entry_id, recipes(title, per_serving)").eq("user_id", userId).eq("date", today).is("eaten_entry_id", null),
    supabase.from("leftovers").select("id, label, portions_left, cooked_on").gt("portions_left", 0).order("cooked_on"),
  ]);

  const me = game.me;
  const doneCount = me.quests.filter((q) => q.done).length;
  const name = displayName(settings.display_name, email);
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
  type PlannedSlot = { id: string; slot: string; kind: string; servings: number; label: string | null; est: Record<string, number | null>; recipes: { title: string; per_serving: Record<string, number | null> } | null };
  const order = ["breakfast", "lunch", "dinner", "snack"];
  const open = ((todaySlots.data ?? []) as unknown as PlannedSlot[]).sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
  const nextSlot = open.find((x) => order.indexOf(x.slot) >= order.indexOf(meal ?? "snack")) ?? open[0];
  const pk = nextSlot ? (nextSlot.recipes ? (nextSlot.recipes.per_serving?.kcal ?? 0) * nextSlot.servings : nextSlot.est?.kcal) : null;
  const pp = nextSlot ? (nextSlot.recipes ? (nextSlot.recipes.per_serving?.protein_g ?? 0) * nextSlot.servings : nextSlot.est?.protein_g) : null;
  const ageDays = (d: string) => Math.round((new Date(`${today}T12:00:00Z`).getTime() - new Date(`${d}T12:00:00Z`).getTime()) / 864e5) + 1;
  const cookToday = plan?.cooking?.find((r) => r.cook_day === weekdayKey(today));
  const idea = meal && meal !== "breakfast" ? (cookToday ?? plan?.cooking?.[0]) : undefined;

  const kcalOver = range != null && t.kcal != null && t.kcal > range.high;

  return (
    <section className="flex flex-col gap-3.5 px-4 pt-4">
      <h1 className="sr-only">Home</h1>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/profile" className="num flex items-center gap-1 text-kcal-ink" aria-label={`Log streak ${me.streaks.log?.current ?? 0} days`}>
            <Flame className="h-5 w-5" strokeWidth={2.5} aria-hidden />
            {me.streaks.log?.current ?? 0}
            {(me.streaks.log?.shields ?? 0) > 0 && <Shield className="h-4 w-4 text-water-ink" aria-label="shield" />}
          </Link>
          <Link href="/profile" className="num flex items-center gap-1 text-gold-ink" aria-label={`${me.coins} coins`}>
            <Coins className="h-5 w-5" strokeWidth={2.5} aria-hidden />
            {me.coins}
          </Link>
        </div>
        <span className="text-[13px] text-muted">{dayLabel(today)}</span>
      </div>

      <LevelUp level={me.level} seen={me.level_seen} title={me.title} today={today} />
      {me.dayReport && <DayReport report={me.dayReport} />}
      <HeroCard name={name} level={me.level} title={me.title} into={me.into} span={me.span} avatar={me.avatar as AvatarLook} />
      <div className="grid grid-cols-3 gap-2 text-center" aria-label="Streaks">
        {(
          [
            ["log", "log", "text-kcal-ink"],
            ["protein", "protein", "text-protein-ink"],
            ["training", "training", "text-train-ink"],
          ] as const
        ).map(([k, label, color]) => (
          <div key={k} className="card px-2 py-2">
            <div className={`num flex items-center justify-center gap-1 text-xl ${color}`}>
              <Flame className="h-4 w-4" strokeWidth={2.5} aria-hidden />
              {me.streaks[k]?.current ?? 0}
            </div>
            <div className="text-[11px] text-muted">
              {label} streak{(me.streaks[k]?.shields ?? 0) > 0 ? " · shield" : ""}
            </div>
          </div>
        ))}
      </div>
      {game.partner && <PartnerChip p={game.partner} />}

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
        <span className="flex items-center gap-1 text-[13px] text-muted">
          {doneCount} / {me.quests.length}
          <Gift className={`h-4 w-4 ${doneCount === me.quests.length && me.quests.length ? "text-gold-ink" : ""}`} aria-hidden />
          {doneCount === me.quests.length && me.quests.length ? "chest opened +50 XP" : "chest +50 XP"}
        </span>
      </div>
      {me.quests.map((q) => {
        const look = QUEST_LOOK[q.key] ?? QUEST_LOOK.meals;
        return <QuestCard key={q.key} title={q.title} share={q.progress} xp={q.xp} Icon={look.Icon} t={look.t} />;
      })}

      <h2 className="text-lg">Next up</h2>
      {nextSlot ? (
        <div className="card flex items-center gap-3 p-4">
          <div className="tile bg-kcal-tint">
            <Utensils className="h-6 w-6 text-kcal-ink" strokeWidth={2.5} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-muted capitalize">
              {nextSlot.slot}
              {nextSlot.kind === "leftover" ? " · leftover" : ""}
            </div>
            <div className="truncate text-[17px] font-black">{nextSlot.recipes?.title ?? nextSlot.label ?? "Planned meal"}</div>
            <div className="text-[13px] text-muted">
              {fmt(pk ?? null)} kcal · {fmt(pp ?? null)} g
            </div>
          </div>
          <AteItButton slotId={nextSlot.id} />
        </div>
      ) : meal ? (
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

      {(leftovers.data ?? []).length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Leftovers in the fridge">
          <span className="text-[13px] text-muted">Fridge:</span>
          {(leftovers.data ?? []).map((l) => {
            const age = ageDays(l.cooked_on);
            const c = age >= 4 ? "border-train text-train-ink" : age >= 3 ? "border-kcal text-kcal-ink" : "border-line";
            return (
              <span key={l.id} className={`rounded-full border-2 bg-card px-2.5 py-1 text-xs font-extrabold ${c}`}>
                {l.label} ×{Number(l.portions_left)} · day {age}
              </span>
            );
          })}
        </div>
      )}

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
