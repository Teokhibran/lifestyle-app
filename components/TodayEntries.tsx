"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EntrySheet } from "./EntrySheet";
import { QuickAdd } from "./QuickAdd";
import { MEALS, kgToLb, type Entry, type Meal } from "@/lib/entries";
import { fmt, money } from "@/lib/format";

const MEAL_TITLES: Record<Meal, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
  grocery: "Groceries",
  weight: "Weight",
};

// Rows grouped by meal. Tap a row to edit or delete it; "Add row" for a manual entry.
export function TodayEntries({
  entries,
  date,
  userId,
  currency,
  startWeight = false,
}: {
  startWeight?: boolean; // opened from + → Weigh-in
  entries: Entry[];
  date: string;
  userId: string;
  currency: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Entry | "new" | "weight" | null>(startWeight ? "weight" : null);
  const [quick, setQuick] = useState(false);
  const [pending, startTransition] = useTransition();

  const groups = MEALS.map((meal) => ({ meal, rows: entries.filter((e) => e.meal === meal) })).filter(
    (g) => g.rows.length,
  );

  return (
    <div className={`flex flex-col gap-4 ${pending ? "opacity-60" : ""}`}>
      {groups.length === 0 && (
        <p className="text-muted">Nothing logged for this day yet.</p>
      )}
      {groups.map(({ meal, rows }) => (
        <section key={meal} className="flex flex-col">
          <h2 className="pb-1 text-sm font-semibold uppercase tracking-wide text-muted">{MEAL_TITLES[meal]}</h2>
          <ul className="divide-y divide-line card">
            {rows.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setEditing(e)}
                  className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      {e.approx && <span className="text-muted">~</span>}
                      {e.item}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {meal === "weight"
                        ? e.notes
                        : meal === "grocery"
                          ? [e.user_id !== userId ? "shared" : null, e.notes].filter(Boolean).join(" · ")
                          : [e.qty != null ? `${fmt(e.qty, 2)} ${e.unit ?? ""}`.trim() : null, e.source === "out" ? "out" : null]
                              .filter(Boolean)
                              .join(" · ")}
                    </span>
                  </span>
                  {meal === "weight" ? (
                    <span className="text-right text-sm">
                      {fmt(e.qty, 1)} kg
                      <span className="block text-xs text-muted">{e.qty != null ? fmt(kgToLb(e.qty), 0) : "–"} lb</span>
                    </span>
                  ) : meal === "grocery" ? (
                    <span className="text-right text-sm">{money(e.cost, e.currency ?? currency)}</span>
                  ) : (
                    <span className="text-right text-sm tabular-nums">
                      {fmt(e.kcal)} kcal
                      <span className="block text-xs text-muted">
                        {fmt(e.protein_g)} g · {money(e.cost, e.currency ?? currency)}
                      </span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setQuick(true)} className="btn-secondary">
          Quick add
        </button>
        <button type="button" onClick={() => setEditing("new")} className="btn-secondary">
          + Add row
        </button>
      </div>

      {quick && (
        <QuickAdd
          date={date}
          currency={currency}
          onClose={() => setQuick(false)}
          onAdded={() => {
            setQuick(false);
            startTransition(() => router.refresh());
          }}
        />
      )}

      {editing && (
        <EntrySheet
          entry={editing === "new" || editing === "weight" ? null : editing}
          preset={editing === "weight" ? { meal: "weight", item: "Weight", unit: "kg" } : undefined}
          date={date}
          defaultCurrency={currency}
          onClose={() => {
            setEditing(null);
            if (startWeight) router.replace(`/today?date=${date}`);
          }}
          onSaved={() => {
            setEditing(null);
            startTransition(() => (startWeight ? router.replace(`/today?date=${date}`) : router.refresh()));
          }}
        />
      )}
    </div>
  );
}
