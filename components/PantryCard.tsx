import Link from "next/link";
import { money } from "@/lib/format";
import type { Pantry } from "@/lib/totals";

// Shared food stock: groceries bought vs. home food eaten (both of you), and what is left at home.
export function PantryCard({ pantry, currency, startSet }: { pantry: Pantry; currency: string; startSet: boolean }) {
  return (
    <div className="flex flex-col gap-2 card p-4 text-sm">
      <div className="flex items-baseline justify-between">
        <span className="font-medium">Food stock at home</span>
        <strong className={`text-base ${pantry.left < 0 ? "text-danger" : ""}`}>
          {money(pantry.left, currency)}
        </strong>
      </div>
      <div className="flex justify-between text-muted">
        <span>This week: bought {money(pantry.weekBought, currency)}</span>
        <span>used {money(pantry.weekUsed, currency)}</span>
      </div>
      {pantry.usedUnknown > 0 && (
        <p className="text-xs text-muted">
          {pantry.usedUnknown} home {pantry.usedUnknown === 1 ? "row has" : "rows have"} no cost this week, so used is low.
        </p>
      )}
      {pantry.missingRates.length > 0 && (
        <p className="text-xs text-danger">
          No rate for {pantry.missingRates.join(", ")}; those costs are left out.
        </p>
      )}
      {!startSet && pantry.left < 0 && (
        <p className="text-xs text-muted">
          Below zero means you ate food bought before tracking.{" "}
          <Link href="/settings/targets" className="text-link">
            Set what was at home when you started
          </Link>
          .
        </p>
      )}
    </div>
  );
}
