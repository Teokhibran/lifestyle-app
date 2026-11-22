"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CalendarSheet } from "./CalendarSheet";
import { addDays, dayLabel, weekLabel } from "@/lib/dates";

// Day switcher: arrows for the next/previous day, tap the middle to pick a day on a calendar.
export function DateNav({ date, today, basePath }: { date: string; today: string; basePath: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const href = (d: string) => (d === today ? basePath : `${basePath}?date=${d}`);

  return (
    <div className={`flex items-center gap-2 ${pending ? "opacity-60" : ""}`}>
      <Link
        href={href(addDays(date, -1))}
        aria-label="Previous day"
        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-lg"
      >
        ‹
      </Link>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Pick a day on the calendar"
        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-surface px-3"
      >
        <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" strokeLinecap="round" />
        </svg>
        <span className="flex flex-col items-center leading-tight">
          <span className="font-medium">{date === today ? `Today · ${dayLabel(date)}` : dayLabel(date)}</span>
          <span className="text-xs text-muted">{weekLabel(date)}</span>
        </span>
      </button>
      <Link
        href={href(addDays(date, 1))}
        aria-label="Next day"
        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-lg"
      >
        ›
      </Link>
      {date !== today && (
        <Link href={basePath} className="flex min-h-11 items-center rounded-xl px-1 text-sm text-accent">
          Today
        </Link>
      )}
      {open && (
        <CalendarSheet
          date={date}
          today={today}
          onClose={() => setOpen(false)}
          onPick={(d) => {
            setOpen(false);
            if (d !== date) startTransition(() => router.push(href(d)));
          }}
        />
      )}
    </div>
  );
}
