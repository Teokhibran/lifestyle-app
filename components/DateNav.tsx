"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, dayLabel, weekLabel } from "@/lib/dates";

// Day switcher: arrows, tap the label to pick a date, "Today" link when away from today.
export function DateNav({ date, today, basePath }: { date: string; today: string; basePath: string }) {
  const router = useRouter();
  const href = (d: string) => (d === today ? basePath : `${basePath}?date=${d}`);

  return (
    <div className="flex items-center gap-2">
      <Link
        href={href(addDays(date, -1))}
        aria-label="Previous day"
        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-lg"
      >
        ‹
      </Link>
      <label className="relative flex min-h-11 flex-1 cursor-pointer flex-col items-center justify-center rounded-xl bg-surface px-3 text-center">
        <span className="font-medium">{date === today ? `Today · ${dayLabel(date)}` : dayLabel(date)}</span>
        <span className="text-xs text-muted">{weekLabel(date)}</span>
        <input
          type="date"
          value={date}
          aria-label="Pick a date"
          onChange={(e) => e.target.value && router.push(href(e.target.value))}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
      <Link
        href={href(addDays(date, 1))}
        aria-label="Next day"
        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-lg"
      >
        ›
      </Link>
      {date !== today && (
        <Link href={basePath} className="flex min-h-11 items-center rounded-xl px-2 text-sm text-accent">
          Today
        </Link>
      )}
    </div>
  );
}
