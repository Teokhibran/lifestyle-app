"use client";

import { useEffect, useMemo, useState } from "react";
import { matchesFood, type Food } from "./FoodsManager";
import { fmt, money } from "@/lib/format";

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
type FoodMeal = (typeof MEALS)[number];

function mealNow(): FoodMeal {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 21 ? "dinner" : "snack";
}

// Today → Quick add: pick a saved food, servings and meal. No Claude call.
export function QuickAdd({ date, currency, onClose, onAdded }: { date: string; currency: string; onClose: () => void; onAdded: () => void }) {
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<Food | null>(null);
  const [servings, setServings] = useState("1");
  const [meal, setMeal] = useState<FoodMeal>(mealNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/foods")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { foods: Food[] }) => setFoods(j.foods))
      .catch(() => setError("Could not load saved foods."));
  }, []);

  const list = useMemo(() => (foods ?? []).filter((f) => matchesFood(f, q)), [foods, q]);
  const n = Number(servings.replace(",", "."));
  const valid = Number.isFinite(n) && n > 0;
  const step = (d: number) => setServings((s) => String(Math.max(0.5, Math.round(((Number(s) || 0) + d) * 2) / 2)));

  async function add() {
    if (!pick || !valid) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, food_slug: pick.slug, meal, servings: n }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "Could not add.");
    onAdded();
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" style={{ bottom: "calc(0px - var(--bottom-gap, 0px))" }} onClick={onClose}>
      <div
        role="dialog"
        aria-label="Quick add"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[640px] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{pick ? pick.name : "Quick add"}</h2>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 text-muted" aria-label="Close">
            ✕
          </button>
        </div>

        {!pick ? (
          <>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search saved foods"
              aria-label="Search saved foods"
              className="field"
            />
            {foods == null && !error && <div className="h-40 animate-pulse rounded-xl bg-surface" />}
            {foods && list.length === 0 && (
              <p className="text-muted">{foods.length ? "No match." : "No saved foods yet. Log a food twice in the Log and Claude saves it."}</p>
            )}
            <ul className="divide-y divide-line rounded-xl border border-line">
              {list.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => setPick(f)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{f.name}</span>
                      <span className="block truncate text-xs text-muted">{f.serving}</span>
                    </span>
                    <span className="text-right text-sm tabular-nums">
                      {fmt(f.kcal)} kcal
                      <span className="block text-xs text-muted">{fmt(f.protein_g)} g</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">1 serving = {pick.serving ?? "1 serving"}</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => step(-0.5)} className="btn-secondary min-w-14 text-xl" aria-label="Fewer servings">
                −
              </button>
              <input
                type="text"
                inputMode="decimal"
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                aria-label="Servings"
                className="field min-w-0 flex-1 text-center"
              />
              <button type="button" onClick={() => step(0.5)} className="btn-secondary min-w-14 text-xl" aria-label="More servings">
                +
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {MEALS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={meal === m}
                  onClick={() => setMeal(m)}
                  className={`min-h-11 rounded-xl border text-sm capitalize ${meal === m ? "border-accent bg-accent text-[var(--accent-fg)]" : "border-line"}`}
                >
                  {m}
                </button>
              ))}
            </div>
            {valid && (
              <p className="text-sm tabular-nums">
                {fmt(pick.kcal == null ? null : pick.kcal * n)} kcal · {fmt(pick.protein_g == null ? null : pick.protein_g * n)} g protein ·{" "}
                {money(pick.cost == null ? null : pick.cost * n, pick.currency ?? currency)}
              </p>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setPick(null)} className="btn-secondary flex-1">
                Back
              </button>
              <button type="button" onClick={add} disabled={busy || !valid} className="btn-primary flex-1">
                {busy ? "Adding…" : "Add"}
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
