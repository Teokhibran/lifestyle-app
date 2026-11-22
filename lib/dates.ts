// Local calendar dates as "YYYY-MM-DD" strings. Weeks run Sunday to Saturday.
// Calendar math uses Date.UTC on the date parts only, so DST never shifts a day.

export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== "string") return false;
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function parts(date: string): Date {
  if (!isIsoDate(date)) throw new Error(`Bad date: ${date}`);
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's calendar date in a time zone, e.g. todayIn("America/Chicago"). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(date: string, n: number): string {
  const d = parts(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekdayIndex(date: string): number {
  return parts(date).getUTCDay();
}

export function weekdayKey(date: string): WeekdayKey {
  return WEEKDAY_KEYS[weekdayIndex(date)];
}

/** The Sunday on or before the date. */
export function weekStart(date: string): string {
  return addDays(date, -weekdayIndex(date));
}

export function weekEnd(date: string): string {
  return addDays(weekStart(date), 6);
}

/** Sunday..Saturday of the week starting on weekStart. */
export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Nov 15" */
export function shortDate(date: string): string {
  const d = parts(date);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "Sat, Nov 14" */
export function dayLabel(date: string): string {
  return `${DAYS[weekdayIndex(date)]}, ${shortDate(date)}`;
}

/** "Week of Nov 8" */
export function weekLabel(date: string): string {
  return `Week of ${shortDate(weekStart(date))}`;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-11" for a date. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function isIsoMonth(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/** Month n months after "YYYY-MM". */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "November 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** Calendar grid for a month, Sunday first: whole weeks, null for days outside the month. */
export function monthGrid(month: string): Array<string | null> {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const cells: Array<string | null> = Array(weekdayIndex(first)).fill(null);
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Grocery trips for the coming week count in that week: the coming Sunday. Otherwise the trip day. */
export function groceryDate(tripDate: string, forNextWeek: boolean): string {
  return forNextWeek ? addDays(weekStart(tripDate), 7) : tripDate;
}
