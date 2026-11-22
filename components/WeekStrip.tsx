import Link from "next/link";
import type { DayState, TrainDay } from "@/lib/server/training";

const DOT: Record<DayState, string> = {
  done: "bg-accent",
  skipped: "bg-red-500",
  moved: "bg-amber-500",
  upcoming: "border border-muted",
  missed: "bg-red-500/40",
  rest: "bg-transparent",
};
export const STATE_LABEL: Record<DayState, string> = {
  done: "done",
  skipped: "skipped",
  moved: "moved",
  upcoming: "upcoming",
  missed: "not logged",
  rest: "rest",
};
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Sun-Sat: planned session per day and a dot for done / skipped / moved / upcoming.
export function WeekStrip({ days, today }: { days: TrainDay[]; today: string }) {
  return (
    <ol className="grid grid-cols-7 gap-1">
      {days.map((d, i) => {
        const type = d.workouts.find((w) => w.status === "done")?.session_type ?? d.planned;
        return (
          <li key={d.date}>
            <Link
              href={`/train/${d.date}`}
              aria-label={`${d.date}: ${type}, ${d.workouts.length ? d.workouts.map((w) => `${w.session_type} ${w.status}`).join(", ") : STATE_LABEL[d.state]}`}
              className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-2 text-center ${
                d.date === today ? "border border-accent" : "bg-surface"
              }`}
            >
              <span className="text-xs text-muted">{LETTER[i]}</span>
              <span className="text-sm tabular-nums">{Number(d.date.slice(8))}</span>
              <span className={`w-full truncate text-[11px] ${type === "rest" ? "text-muted" : "font-medium"}`}>
                {type === "rest" ? "rest" : cap(type)}
              </span>
              {/* One dot per logged session (a day can hold a done and a skipped one); else the day's state. */}
              <span className="flex h-2 items-center gap-0.5">
                {(d.workouts.length ? d.workouts.map((w) => w.status as DayState) : [d.state]).slice(0, 3).map((st, k) => (
                  <span key={k} className={`h-2 w-2 rounded-full ${DOT[st] ?? DOT.done}`} />
                ))}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
