import { Swords } from "lucide-react";
import type { BossView } from "@/lib/game/boss-server";
import { money } from "@/lib/format";

const ATTACKS = [
  ["training", "Training", "text-train-ink"],
  ["protein", "Protein", "text-protein-ink"],
  ["kcal", "Calories", "text-kcal-ink"],
  ["budget", "Budget", "text-gold-ink"],
  ["data", "Weigh-ins + logs", "text-water-ink"],
] as const;

// Household boss on Home (docs/06): HP taken, five attacks, each person's hits. Counts only.
export function BossCard({ boss, meId, partnerName, currency }: { boss: BossView; meId: string; partnerName: string | null; currency: string }) {
  const mine = boss.by_user[meId];
  const theirs = Object.entries(boss.by_user).find(([id]) => id !== meId)?.[1];
  const left = boss.budget != null ? boss.budget - boss.spend : null;
  return (
    <div className="card card-boss flex flex-col gap-2.5 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="tile bg-kcal-tint">
            <Swords className="h-6 w-6 text-kcal-ink" strokeWidth={2.5} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="text-[13px] text-muted">{boss.result ? `Team boss · ${boss.result === "win" ? "beaten!" : "got away"}` : `Team boss · ${boss.days_left} day${boss.days_left === 1 ? "" : "s"} left`}</div>
            <div className="truncate text-[19px] font-black">{boss.name}</div>
          </div>
        </div>
        <span className="num text-2xl text-kcal-ink">{boss.pct}%</span>
      </div>
      <div className="h-[18px] overflow-hidden rounded-full bg-[var(--boss-track)]" role="progressbar" aria-label="Boss damage" aria-valuenow={boss.pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-[#EA580C]" style={{ width: `${boss.pct}%` }} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ATTACKS.map(([k, label, ink]) => (
          <span key={k} className={`rounded-full border-2 border-[var(--boss-line)] bg-card px-2.5 py-0.5 text-xs font-extrabold ${ink}`}>
            {label} {Math.round(boss.damage[k] * 100)}%
          </span>
        ))}
      </div>
      <div className="text-[13px] text-muted">
        You {mine?.hits ?? 0} hits{theirs ? ` · ${partnerName ?? "Partner"} ${theirs.hits} hits` : ""}
        {left != null ? ` · Budget ${left >= 0 ? `${money(left, currency)} left` : `${money(-left, currency)} over`}` : ""}
        {boss.result === "win" && boss.loot ? ` · loot: ${boss.loot}` : ""}
      </div>
    </div>
  );
}
