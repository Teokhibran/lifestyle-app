import { NUTRIENT_KEYS, NUTRIENT_LABELS, type NutrientKey } from "@/lib/entries";
import { fmt, money } from "@/lib/format";
import type { Settings } from "@/lib/settings";
import type { DayTotals, WeekSpend } from "@/lib/totals";

function Bar({
  label,
  value,
  target,
  text,
  over = "warn",
  color = "bg-accent",
}: {
  color?: string; // fill class, e.g. bg-kcal
  label: string;
  value: number | null;
  target: number | null;
  text: string;
  /** what going over the target means: warn (red) or fine (protein, fiber) */
  over?: "warn" | "fine";
}) {
  const pct = value != null && target ? Math.min(100, (value / target) * 100) : 0;
  const isOver = value != null && target != null && value > target;
  const fill = isOver && over === "warn" ? "bg-danger" : color;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className={`num ${isOver && over === "warn" ? "text-danger" : "text-muted"}`}>{text}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const TARGET_KEY: Partial<Record<NutrientKey, keyof Settings>> = {
  kcal: "kcal",
  protein_g: "protein_g",
  carbs_g: "carbs_g",
  fat_g: "fat_g",
  fiber_g: "fiber_g",
};
const MAX_KEY: Partial<Record<NutrientKey, keyof Settings>> = {
  sodium_mg: "sodium_mg_max",
  sat_fat_g: "sat_fat_g_max",
};

function ofTarget(v: number | null, t: number | null, unit: string, missing?: number) {
  const val = v == null ? "–" : `${fmt(v)}${unit}`;
  const tail = missing ? ` (${missing} unknown)` : "";
  return (t == null ? val : `${val} / ${fmt(t)}${unit}`) + tail;
}

export function TotalsBars({
  totals,
  settings,
  spend,
  budget,
}: {
  totals: DayTotals;
  settings: Settings;
  spend: WeekSpend;
  budget: number | null;
}) {
  const cur = settings.currency;
  return (
    <div className="flex flex-col gap-3 card p-4">
      <Bar label="Calories" color="bg-kcal" value={totals.kcal} target={settings.kcal} text={ofTarget(totals.kcal, settings.kcal, "")} />
      <Bar
        label="Protein"
        color="bg-protein"
        value={totals.protein_g}
        target={settings.protein_g}
        over="fine"
        text={ofTarget(totals.protein_g, settings.protein_g, " g")}
      />
      <Bar
        label="Fiber"
        color="bg-water"
        value={totals.fiber_g}
        target={settings.fiber_g}
        over="fine"
        text={ofTarget(totals.fiber_g, settings.fiber_g, " g", totals.missing.fiber_g)}
      />
      <Bar
        label="Food spend this week"
        color="bg-gold"
        value={spend.total}
        target={budget}
        text={budget == null ? money(spend.total, cur) : `${money(spend.total, cur)} of ${money(budget, cur)}`}
      />
      {spend.missingRates.length > 0 && (
        <p className="text-xs text-danger">
          No rate for {spend.missingRates.join(", ")}; those costs are left out. Add it in Settings → Currency.
        </p>
      )}

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm text-link">
          <span className="group-open:hidden">All nutrients</span>
          <span className="hidden group-open:inline">Hide nutrients</span>
        </summary>
        <table className="w-full text-sm">
          <tbody>
            {NUTRIENT_KEYS.map((k) => {
              const { label, unit } = NUTRIENT_LABELS[k];
              const target = TARGET_KEY[k] ? (settings[TARGET_KEY[k]] as number | null) : null;
              const max = MAX_KEY[k] ? (settings[MAX_KEY[k]] as number | null) : null;
              const v = totals[k];
              const over = max != null && v != null && v > max;
              return (
                <tr key={k} className="border-t border-line">
                  <td className="py-1.5">{label}</td>
                  <td className={`py-1.5 text-right ${over ? "text-danger" : ""}`}>
                    {v == null ? "–" : `${fmt(v, 1)} ${unit}`}
                    {target != null && <span className="text-muted"> / {fmt(target)}</span>}
                    {max != null && <span className="text-muted"> / max {fmt(max)}</span>}
                    {totals.missing[k] ? (
                      <span className="text-muted"> · {totals.missing[k]} unknown</span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            <tr className="border-t border-line">
              <td className="py-1.5">Cost today</td>
              <td className="py-1.5 text-right">{money(totals.cost, cur)}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </div>
  );
}
