// Loads and trims what Claude needs for one Log message (docs/04 "Cost control").
import { addDays, todayIn, weekStart } from "@/lib/dates";
import type { Entry } from "@/lib/entries";
import { getSettings, getWeekSpend } from "@/lib/server/data";
import { loadProgram, loadTargets, weekWorkouts, type Exercise, type TargetRow, type WeekWorkout } from "@/lib/server/training";
import type { Session } from "@/lib/server/session";
import type { Household, Settings } from "@/lib/settings";
import { dayTotals, type DayTotals, type WeekSpend } from "@/lib/totals";

type Db = Session["supabase"];

export type SavedFood = {
  id: string;
  slug: string;
  name: string;
  serving: string | null;
  aliases: string[];
  kcal: number | null;
  protein_g: number | null;
  cost: number | null;
  currency: string | null;
  times_used: number;
};

export type ChatContext = {
  userId: string;
  date: string; // the day the message is about (Log date chip)
  today: string; // real today in the user's timezone
  weekStart: string;
  settings: Settings;
  household: Household;
  blueprint: Array<{ key: string; title: string; body_md: string }>;
  foods: SavedFood[];
  entries: Entry[]; // own food/weight rows for `date`
  totals: DayTotals;
  spend: WeekSpend;
  weighIns: Array<{ date: string; qty: number | null }>;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  program: Exercise[];
  targets: TargetRow[]; // latest per lift and version
  workouts: WeekWorkout[]; // this week
};

const BLUEPRINT_ORDER = ["rules", "stores_prices", "cooking", "goal_notes", "schedule_notes", "last_week"];
const BLUEPRINT_WORDS = 1500;
const HISTORY = 20;
const FOODS = 60;

/** Keep sections in priority order until ~1,500 words, cutting the last one short. */
export function trimBlueprint<T extends { key: string; body_md: string }>(rows: T[], maxWords = BLUEPRINT_WORDS): T[] {
  const sorted = [...rows].sort((a, b) => rank(a.key) - rank(b.key));
  const out: T[] = [];
  let left = maxWords;
  for (const r of sorted) {
    if (left <= 0) break;
    const words = r.body_md.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    if (words.length <= left) {
      out.push(r);
      left -= words.length;
    } else {
      out.push({ ...r, body_md: words.slice(0, left).join(" ") + " …" });
      left = 0;
    }
  }
  return out;
}

function rank(key: string) {
  const i = BLUEPRINT_ORDER.indexOf(key);
  return i === -1 ? BLUEPRINT_ORDER.length : i;
}

export async function loadContext(
  db: Db,
  userId: string,
  date: string,
  excludeMessageId?: string | null,
): Promise<ChatContext> {
  const { settings, household } = await getSettings(db);
  const start = weekStart(date);

  const [bp, foods, day, weights, msgs, spend, program, targets, workouts] = await Promise.all([
    db.from("blueprint_sections").select("key, title, body_md").eq("user_id", userId),
    db
      .from("foods")
      .select("id, slug, name, serving, aliases, kcal, protein_g, cost, currency, times_used")
      .eq("user_id", userId)
      .order("times_used", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(FOODS),
    db.from("entries").select("*").eq("user_id", userId).eq("date", date).order("seq").order("created_at"),
    db
      .from("entries")
      .select("date, qty")
      .eq("user_id", userId)
      .eq("meal", "weight")
      .gte("date", start)
      .lte("date", addDays(start, 6))
      .order("date"),
    db
      .from("messages")
      .select("role, content, image_path, image_paths")
      .eq("user_id", userId)
      .eq("week_start", start)
      // The message being answered is sent separately; don't repeat it as history.
      .neq("id", excludeMessageId ?? "00000000-0000-0000-0000-000000000000")
      .order("created_at", { ascending: false })
      .limit(HISTORY),
    getWeekSpend(db, start, settings),
    loadProgram(db, userId),
    loadTargets(db, userId),
    weekWorkouts(db, userId, start),
  ]);
  for (const r of [bp, foods, day, weights, msgs]) if (r.error) throw new Error(r.error.message);

  const entries = ((day.data ?? []) as Entry[]).filter((e) => e.meal !== "grocery");
  return {
    userId,
    date,
    today: todayIn(settings.timezone),
    weekStart: start,
    settings,
    household,
    blueprint: trimBlueprint((bp.data ?? []) as ChatContext["blueprint"]),
    foods: (foods.data ?? []) as SavedFood[],
    entries,
    totals: dayTotals(entries, { base: settings.currency, rates: settings.rates }),
    spend,
    weighIns: (weights.data ?? []) as ChatContext["weighIns"],
    program,
    targets: targets.latest,
    workouts,
    // Earlier photos are not re-sent (tokens); a marker keeps the conversation readable.
    history: ((msgs.data ?? []) as Array<ChatContext["history"][number] & { image_path: string | null; image_paths: string[] | null }>)
      .reverse()
      .map((m) => ({
        role: m.role,
        content: m.image_path ? `${(m.image_paths?.length ?? 1) > 1 ? `[sent ${m.image_paths!.length} photos]` : "[sent a photo]"} ${m.content}`.trim() : m.content,
      }))
      .filter((m) => m.content.trim()),
  };
}
