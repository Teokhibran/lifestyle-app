import Link from "next/link";
import { Sparkline } from "@/components/Sparkline";
import { cap } from "@/components/WeekStrip";
import { shortDate } from "@/lib/dates";
import { normName } from "@/lib/exercise-match";
import { requireSession } from "@/lib/server/session";
import { loadProgram, loadTargets } from "@/lib/server/training";
import { liftLevels } from "@/lib/server/lift-levels";
import { Trophy } from "lucide-react";

export const metadata = { title: "Current numbers" };

const ORDER = ["push", "pull", "legs", "upper", "lower", "cardio", "other"];

export default async function NumbersPage() {
  const { supabase, userId } = await requireSession();
  const [program, targets, levels, prs] = await Promise.all([
    loadProgram(supabase, userId),
    loadTargets(supabase, userId),
    liftLevels(supabase, userId),
    supabase.from("xp_events").select("ref_id, date, note").eq("user_id", userId).eq("kind", "pr").order("date", { ascending: false }),
  ]);
  // Latest PR per lift (gold), from the game's PR awards.
  const lastPr = new Map<string, string>();
  for (const p of prs.data ?? []) if (!lastPr.has(p.ref_id)) lastPr.set(p.ref_id, p.date);
  const key = (id: string, name: string | null) => `${id}|${normName(name ?? "")}`;
  const trend = (id: string, name: string | null) =>
    targets.history
      .filter((t) => key(t.exercise_id, t.exercise_name) === key(id, name) && t.best_weight != null)
      .sort((a, b) => (a.as_of < b.as_of ? -1 : a.as_of > b.as_of ? 1 : 0))
      .map((t) => Number(t.best_weight));

  return (
    <section className="flex flex-col gap-4 px-4 pt-2">
      <Link href="/train" className="-ml-1 flex min-h-11 items-center self-start px-1 text-link">
        ‹ Train
      </Link>
      <h1 className="text-2xl">Lifts</h1>
      <p className="-mt-2 text-sm text-muted">Best working set and the next target, updated each time you log. A lift levels up each time you set a new best weight; PRs in gold.</p>
      {ORDER.map((kind) => {
        const ex = program.filter((e) => e.session_type === kind && e.active);
        if (!ex.length) return null;
        return (
          <div key={kind} className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{cap(kind)}</h2>
            <ul className="divide-y divide-line card">
              {ex.map((e) => {
                const ts = targets.latest.filter((t) => t.exercise_id === e.id);
                if (!ts.length)
                  return (
                    <li key={e.id} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                      <span>{e.name}</span>
                      <span className="text-sm text-muted">not done yet</span>
                    </li>
                  );
                return ts.map((t) => (
                  <li key={t.id} className={`flex items-center gap-3 px-3 py-2 ${lastPr.get(e.id) === t.as_of ? "bg-gold-tint" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate">
                        {e.name} <span className="num text-xs text-link">Lv {levels.get(e.id) ?? 1}</span>
                        {lastPr.get(e.id) === t.as_of && (
                          <span className="num flex items-center gap-0.5 text-xs text-gold-ink">
                            <Trophy className="h-3.5 w-3.5" aria-hidden /> PR
                          </span>
                        )}
                      </span>
                      {t.exercise_name && t.exercise_name !== e.name && (
                        <span className="block truncate text-xs text-muted">as {t.exercise_name}</span>
                      )}
                      <span className="block text-sm">
                        <span className="tabular-nums">
                          {t.best_weight ?? "–"} x {t.best_reps ?? "–"} {t.unit ?? ""}
                        </span>
                        <span className="text-muted"> · {shortDate(t.as_of)}</span>
                      </span>
                      <span className="block truncate text-sm text-link">
                        {t.next_reps_text ?? (t.next_weight != null ? `${t.next_weight}` : "")}
                      </span>
                    </span>
                    <Sparkline values={trend(e.id, t.exercise_name)} inverse={e.assisted} />
                  </li>
                ));
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
