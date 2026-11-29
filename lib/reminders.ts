// Which reminders are due right now for one person. Pure, so it can be tested; the cron route does the I/O.
import { WEEKDAY_KEYS, type WeekdayKey } from "./dates";

export type Reminders = {
  weigh_in: { on: boolean; day: WeekdayKey; time: string }; // weekly
  food_log: { on: boolean; time: string }; // daily
  start_week: { on: boolean; day: WeekdayKey; time: string };
  cook: { on: boolean; time: string };
};
export type ReminderKind = keyof Reminders;

export const DEFAULT_REMINDERS: Reminders = {
  weigh_in: { on: true, day: "sat", time: "07:30" },
  food_log: { on: true, time: "20:30" },
  start_week: { on: true, day: "sat", time: "10:00" },
  cook: { on: true, time: "16:00" },
};

/** A reminder still goes out if the scheduler was late, but not hours later (no 3 a.m. "weigh in"). */
export const LATE_WINDOW_MIN = 180;

export type Due = { kind: ReminderKind; title: string; body: string; url: string };

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Local date, HH:MM and weekday in a timezone. */
export function localNow(timeZone: string, now: Date = new Date()): { date: string; time: string; weekday: WeekdayKey } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const weekday = parts.weekday.toLowerCase().slice(0, 3) as WeekdayKey;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, weekday };
}

function inWindow(now: string, at: string): boolean {
  const d = mins(now) - mins(at);
  return d >= 0 && d < LATE_WINDOW_MIN;
}

export function dueReminders(input: {
  reminders: Partial<Reminders> | null | undefined;
  cookDays: string[];
  now: { date: string; time: string; weekday: WeekdayKey };
  sentToday: Set<string>;
  weighedToday: boolean;
  recipes?: string[]; // this week's recipes for the cook day text
  /** today's food so far, for the evening reminder; dinnerLogged skips it */
  food?: { dinnerLogged: boolean; kcal: number | null; protein_g: number | null; kcalTarget: number | null; proteinTarget: number | null };
}): Due[] {
  const r = { ...DEFAULT_REMINDERS, ...(input.reminders ?? {}) };
  // Saved before the weekly change: weigh-in had no day.
  r.weigh_in = { ...DEFAULT_REMINDERS.weigh_in, ...r.weigh_in };
  r.food_log = { ...DEFAULT_REMINDERS.food_log, ...r.food_log };
  const out: Due[] = [];
  const due = (k: ReminderKind, at: string) => r[k].on && !input.sentToday.has(k) && inWindow(input.now.time, at);

  if (input.now.weekday === r.weigh_in.day && due("weigh_in", r.weigh_in.time) && !input.weighedToday)
    out.push({
      kind: "weigh_in",
      title: "Weekly weigh-in",
      body: "After the bathroom, before eating. Type the number in the Log.",
      url: "/log",
    });
  if (due("food_log", r.food_log.time) && !input.food?.dinnerLogged) {
    const f = input.food;
    const so =
      f && f.kcal != null
        ? `So far: ${Math.round(f.kcal)}${f.kcalTarget ? ` of ${f.kcalTarget}` : ""} kcal, ${Math.round(f.protein_g ?? 0)}${f.proteinTarget ? ` of ${f.proteinTarget}` : ""} g protein. `
        : "Nothing logged yet today. ";
    // Game (docs/10): mention the protein quest.
    const quest = f?.proteinTarget ? `Protein quest ${Math.min(100, Math.round(((f.protein_g ?? 0) / f.proteinTarget) * 100))}%. ` : "";
    out.push({ kind: "food_log", title: "Log today's food", body: `${so}${quest}Add what you ate.`, url: "/log" });
  }
  if (input.now.weekday === r.start_week.day && due("start_week", r.start_week.time))
    out.push({
      kind: "start_week",
      title: "Plan the week",
      body: "Wrap this week, then Start week: send a fridge photo and get the plan and grocery list.",
      url: "/plan",
    });
  if (input.cookDays.includes(input.now.weekday) && due("cook", r.cook.time))
    out.push({
      kind: "cook",
      title: "Cook day",
      body: input.recipes?.length ? `Today: ${input.recipes.slice(0, 3).join(", ")}.` : "Batch-cook for the next few days.",
      url: "/plan",
    });
  return out;
}

export const isWeekday = (d: unknown): d is WeekdayKey => (WEEKDAY_KEYS as readonly string[]).includes(d as string);
