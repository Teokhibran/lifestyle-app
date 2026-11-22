// Reads and writes used by route handlers and server components. Always as the signed-in user.
import { cache } from "react";
import { addDays, isIsoDate, weekStart } from "@/lib/dates";
import { fillLegacyIds, type CsvError, type FoodFields } from "@/lib/csv";
import type { Entry, EntryFields } from "@/lib/entries";
import { DEFAULT_SETTINGS, type Household, type Settings, type SettingsPatch } from "@/lib/settings";
import {
  dayTotals,
  pantry,
  weekSpend,
  weekWeightAvg,
  type DayTotals,
  type Pantry,
  type PantryRow,
  type WeekSpend,
} from "@/lib/totals";
import { HttpError, type Session } from "./session";

type Db = Session["supabase"];

const HOUSEHOLD_COLS = "id, weekly_budget, pantry_start";

function fail(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Settings + household
// ---------------------------------------------------------------------------

/**
 * The user's settings row (created with defaults on first use) and their household.
 * Cached per request, so a page and the helpers it calls share one lookup.
 */
export const getSettings = cache(async (db: Db): Promise<{ settings: Settings; household: Household }> => {
  const read = () =>
    Promise.all([
      db.from("settings").select("*").maybeSingle(),
      db.from("households").select(HOUSEHOLD_COLS).maybeSingle(),
    ]);
  let [sel, hh] = await read();
  fail(sel.error, "settings");
  fail(hh.error, "household");

  if (!sel.data || !hh.data) {
    // First visit: join or create the household, then create default settings.
    const { error } = await db.rpc("ensure_household");
    fail(error, "ensure_household");
    if (!sel.data) {
      const ins = await db.from("settings").upsert(DEFAULT_SETTINGS, { onConflict: "user_id" });
      fail(ins.error, "create settings");
    }
    [sel, hh] = await read();
    fail(sel.error, "settings");
    fail(hh.error, "household");
  }
  return { settings: sel.data as Settings, household: hh.data as Household };
});

export async function updateSettings(db: Db, patch: SettingsPatch) {
  const { weekly_budget, pantry_start, ...rest } = patch;
  const { household } = await getSettings(db);
  if (Object.keys(rest).length) {
    const { error } = await db.from("settings").update(rest).not("id", "is", null);
    fail(error, "update settings");
  }
  const shared = Object.fromEntries(
    Object.entries({ weekly_budget, pantry_start }).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(shared).length) {
    const { error } = await db.from("households").update(shared).eq("id", household.id);
    fail(error, "update household");
  }
  const [sel, hh] = await Promise.all([
    db.from("settings").select("*").single(),
    db.from("households").select(HOUSEHOLD_COLS).eq("id", household.id).single(),
  ]);
  fail(sel.error, "settings");
  fail(hh.error, "household");
  return { settings: sel.data as Settings, household: hh.data as Household };
}

// ---------------------------------------------------------------------------
// Day and week
// ---------------------------------------------------------------------------

export type DayData = {
  date: string;
  weekStart: string;
  entries: Entry[];
  totals: DayTotals;
  spend: WeekSpend;
  pantry: Pantry;
  budget: number | null;
  weight: { kg: number | null; weekAvg: number | null; weekCount: number };
  settings: Settings;
};

/** Household food spend for a week: shared groceries + every member's food bought out. */
export async function getWeekSpend(db: Db, start: string, settings: Settings): Promise<WeekSpend> {
  const { data, error } = await db.rpc("household_spend", { p_from: start, p_to: addDays(start, 6) });
  fail(error, "household_spend");
  const rows = (data ?? []) as Array<{ kind: "grocery" | "out"; currency: string | null; total: number }>;
  return weekSpend(
    rows.map((r) => ({
      meal: r.kind === "grocery" ? "grocery" : "lunch",
      source: r.kind === "grocery" ? "grocery" : "out",
      cost: Number(r.total),
      currency: r.currency,
    })),
    settings.rates ?? {},
    settings.currency,
  );
}

export async function getDay(db: Db, userId: string, date: string): Promise<DayData> {
  if (!isIsoDate(date)) throw new HttpError(400, "Bad date");
  const { settings, household } = await getSettings(db);
  const start = weekStart(date);

  const [dayRes, weightRes, spend, pantryRes] = await Promise.all([
    // Own rows plus the household's grocery rows (RLS decides).
    db.from("entries").select("*").eq("date", date).order("seq").order("created_at"),
    db
      .from("entries")
      .select("date, meal, qty")
      .eq("user_id", userId)
      .eq("meal", "weight")
      .gte("date", start)
      .lte("date", addDays(start, 6)),
    getWeekSpend(db, start, settings),
    db.rpc("household_pantry", { p_from: start, p_to: addDays(start, 6), p_asof: date }),
  ]);
  fail(pantryRes.error, "household_pantry");
  fail(dayRes.error, "entries");
  fail(weightRes.error, "weights");

  const entries = (dayRes.data ?? []) as Entry[];
  const own = entries.filter((e) => e.user_id === userId);
  const todayWeight = own.filter((e) => e.meal === "weight" && e.qty != null).at(-1);
  const week = weekWeightAvg((weightRes.data ?? []) as Array<Pick<Entry, "meal" | "qty">>);

  return {
    date,
    weekStart: start,
    entries,
    totals: dayTotals(own, { base: settings.currency, rates: settings.rates }),
    spend,
    pantry: pantry(
      (pantryRes.data ?? []) as PantryRow[],
      settings.rates ?? {},
      settings.currency,
      household.pantry_start,
    ),
    budget: household.weekly_budget,
    weight: { kg: todayWeight?.qty ?? null, weekAvg: week.avg, weekCount: week.count },
    settings,
  };
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

/** Next seq for a day so new rows go to the end. */
export async function nextSeq(db: Db, userId: string, date: string): Promise<number> {
  const { data, error } = await db
    .from("entries")
    .select("seq")
    .eq("user_id", userId)
    .eq("date", date)
    .order("seq", { ascending: false })
    .limit(1);
  fail(error, "seq");
  return (data?.[0]?.seq ?? 0) + 1;
}

export type ImportResult = { inserted: number; updated: number; skipped: number; errors: CsvError[] };

/** Upsert CSV rows by legacy_id. Re-importing the same file updates, never duplicates. */
export async function importEntries(
  db: Db,
  userId: string,
  rows: Array<EntryFields & { line: number }>,
  parseErrors: CsvError[],
): Promise<ImportResult> {
  const result: ImportResult = { inserted: 0, updated: 0, skipped: parseErrors.length, errors: [...parseErrors] };
  if (!rows.length) return result;

  const ids = rows.map((r) => r.legacy_id as string);
  const existing = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from("entries")
      .select("legacy_id")
      .eq("user_id", userId)
      .in("legacy_id", ids.slice(i, i + 200));
    fail(error, "existing ids");
    data?.forEach((d) => existing.add(d.legacy_id as string));
  }

  // seq = order within the day, as in the file.
  const seqByDate = new Map<string, number>();
  const payload = rows.map((row) => {
    const { line, ...r } = row;
    void line;
    const seq = (seqByDate.get(r.date) ?? 0) + 1;
    seqByDate.set(r.date, seq);
    return { ...r, user_id: userId, seq };
  });

  for (let i = 0; i < payload.length; i += 500) {
    const chunk = payload.slice(i, i + 500);
    const { error } = await db.from("entries").upsert(chunk, { onConflict: "user_id,legacy_id" });
    if (error) {
      result.skipped += chunk.length;
      result.errors.push({ line: rows[i].line, message: `Rows ${i + 1}-${i + chunk.length}: ${error.message}` });
      continue;
    }
    for (const r of chunk) {
      if (existing.has(r.legacy_id as string)) result.updated++;
      else result.inserted++;
    }
  }
  return result;
}

/** Own rows (not the other member's groceries) for export, oldest first. */
export async function exportEntries(db: Db, userId: string, start?: string): Promise<Entry[]> {
  const all: Entry[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from("entries").select("*").eq("user_id", userId);
    if (start) q = q.gte("date", start).lte("date", addDays(start, 6));
    const { data, error } = await q
      .order("date")
      .order("seq")
      .order("created_at")
      .range(from, from + 999);
    fail(error, "export");
    all.push(...((data ?? []) as Entry[]));
    if (!data || data.length < 1000) break;
  }
  // Save generated ids so the next import of this file matches the same rows.
  const missing = all.filter((e) => !e.legacy_id);
  if (missing.length) {
    const filled = fillLegacyIds(
      missing,
      all.filter((e) => e.legacy_id).map((e) => e.legacy_id as string),
    );
    for (const e of filled) {
      await db.from("entries").update({ legacy_id: e.legacy_id }).eq("id", e.id);
      const target = all.find((a) => a.id === e.id);
      if (target) target.legacy_id = e.legacy_id;
    }
  }
  return all;
}

// ---------------------------------------------------------------------------
// Saved foods
// ---------------------------------------------------------------------------

export async function importFoods(
  db: Db,
  userId: string,
  rows: FoodFields[],
  parseErrors: CsvError[],
): Promise<ImportResult> {
  const result: ImportResult = { inserted: 0, updated: 0, skipped: parseErrors.length, errors: [...parseErrors] };
  if (!rows.length) return result;
  const { data, error } = await db.from("foods").select("slug").eq("user_id", userId);
  fail(error, "foods");
  const existing = new Set((data ?? []).map((d) => d.slug as string));
  const up = await db
    .from("foods")
    .upsert(
      rows.map((r) => ({ ...r, user_id: userId })),
      { onConflict: "user_id,slug" },
    );
  if (up.error) {
    result.skipped += rows.length;
    result.errors.push({ line: 2, message: up.error.message });
    return result;
  }
  for (const r of rows) {
    if (existing.has(r.slug)) result.updated++;
    else result.inserted++;
  }
  return result;
}

export async function countFoods(db: Db, userId: string): Promise<number> {
  const { count, error } = await db.from("foods").select("id", { count: "exact", head: true }).eq("user_id", userId);
  fail(error, "foods count");
  return count ?? 0;
}
