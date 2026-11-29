"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MEALS, NUTRIENT_KEYS, NUTRIENT_LABELS, type Entry, type Meal } from "@/lib/entries";

type Draft = Record<string, string | boolean>;

const MAIN_NUTRIENTS = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const;
const MORE_NUTRIENTS = NUTRIENT_KEYS.filter((k) => !(MAIN_NUTRIENTS as readonly string[]).includes(k));
const NUMBER_FIELDS = ["qty", "cost", ...NUTRIENT_KEYS] as const;

function toDraft(e: Partial<Entry>): Draft {
  const d: Draft = {
    meal: e.meal ?? "snack",
    item: e.item ?? "",
    unit: e.unit ?? "",
    source: e.source ?? "home",
    currency: e.currency ?? "",
    notes: e.notes ?? "",
    approx: e.approx ?? false,
  };
  for (const k of NUMBER_FIELDS) d[k] = e[k] == null ? "" : String(e[k]);
  return d;
}

/** Draft → API body. Empty number fields become null (unknown), never 0. */
function toBody(d: Draft, date: string): { body?: Record<string, unknown>; error?: string } {
  const body: Record<string, unknown> = {
    date,
    meal: d.meal,
    item: String(d.item).trim(),
    unit: d.unit,
    currency: d.currency,
    notes: d.notes,
    approx: d.approx,
    source: d.meal === "grocery" ? "grocery" : d.meal === "weight" ? null : d.source,
  };
  if (!body.item) return { error: "Item is empty." };
  for (const k of NUMBER_FIELDS) {
    const raw = String(d[k]).trim().replace(",", ".");
    if (raw === "") {
      body[k] = null;
      continue;
    }
    const v = Number(raw);
    if (!Number.isFinite(v)) return { error: `${k} is not a number.` };
    body[k] = v;
  }
  return { body };
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field w-full"
        placeholder="–"
      />
    </label>
  );
}

export function EntrySheet({
  entry,
  date,
  defaultCurrency,
  onClose,
  onSaved,
  preset,
}: {
  preset?: Partial<Entry>; // starting values for a new row (e.g. a weigh-in from the + sheet)
  entry: Entry | null; // null = new row
  date: string;
  defaultCurrency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() =>
    toDraft(entry ?? { currency: defaultCurrency, date, ...preset }),
  );
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: string) => (v: string | boolean) => setDraft((d) => ({ ...d, [k]: v }));
  const meal = draft.meal as Meal;

  async function save() {
    const { body, error } = toBody(draft, entry?.date ?? date);
    if (error || !body) return setError(error ?? "Check the fields.");
    setBusy(true);
    setError(null);
    const res = await fetch(entry ? `/api/entries/${entry.id}` : "/api/entries", {
      method: entry ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const j = await res?.json().catch(() => null);
      return setError(j?.error ?? "Could not save. Check your connection.");
    }
    onSaved();
  }

  async function remove() {
    if (!entry) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    const res = await fetch(`/api/entries/${entry.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Could not delete. Check your connection.");
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={entry ? "Edit row" : "Add row"}
        className="flex max-h-[90dvh] w-full max-w-[640px] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{entry ? "Edit row" : "Add row"}</h2>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 text-muted" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Meal</span>
            <select value={meal} onChange={(e) => set("meal")(e.target.value)} className="field w-full">
              {MEALS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          {meal !== "grocery" && meal !== "weight" && (
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Source</span>
              <select
                value={String(draft.source)}
                onChange={(e) => set("source")(e.target.value)}
                className="field w-full"
              >
                <option value="home">home</option>
                <option value="out">out</option>
              </select>
            </label>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">{meal === "grocery" ? "Store" : "Item"}</span>
          <input value={String(draft.item)} onChange={(e) => set("item")(e.target.value)} className="field w-full" />
        </label>

        {meal !== "grocery" && (
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label={meal === "weight" ? "Weight (kg)" : "Amount"}
              value={String(draft.qty)}
              onChange={set("qty")}
            />
            {meal !== "weight" && (
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted">Unit</span>
                <input
                  value={String(draft.unit)}
                  onChange={(e) => set("unit")(e.target.value)}
                  className="field w-full"
                  placeholder="g, ml, pc…"
                />
              </label>
            )}
          </div>
        )}

        {meal !== "weight" && (
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Cost" value={String(draft.cost)} onChange={set("cost")} />
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Currency</span>
              <input
                value={String(draft.currency)}
                onChange={(e) => set("currency")(e.target.value.toUpperCase())}
                className="field w-full uppercase"
                maxLength={3}
              />
            </label>
          </div>
        )}

        {meal !== "grocery" && meal !== "weight" && (
          <>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={Boolean(draft.approx)}
                onChange={(e) => set("approx")(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)]"
              />
              <span>Portion guessed (~)</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {MAIN_NUTRIENTS.map((k) => (
                <NumberField
                  key={k}
                  label={`${NUTRIENT_LABELS[k].label} (${NUTRIENT_LABELS[k].unit})`}
                  value={String(draft[k])}
                  onChange={set(k)}
                />
              ))}
            </div>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm text-link">More nutrients</summary>
              <div className="grid grid-cols-3 gap-2">
                {MORE_NUTRIENTS.map((k) => (
                  <NumberField
                    key={k}
                    label={`${NUTRIENT_LABELS[k].label} (${NUTRIENT_LABELS[k].unit})`}
                    value={String(draft[k])}
                    onChange={set(k)}
                  />
                ))}
              </div>
            </details>
          </>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Notes</span>
          <textarea
            value={String(draft.notes)}
            onChange={(e) => set("notes")(e.target.value)}
            rows={2}
            className="field w-full py-3"
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          {entry && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="btn-secondary flex-1 text-danger"
            >
              {confirmDelete ? "Tap again to delete" : "Delete"}
            </button>
          )}
          <button type="button" onClick={save} disabled={busy} className="btn-primary flex-1">
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
        {entry && entry.source === "home" && ["breakfast", "lunch", "dinner", "snack"].includes(entry.meal) && (
          <button
            type="button"
            disabled={busy}
            className="self-center text-sm text-link"
            onClick={async () => {
              setBusy(true);
              const res = await fetch("/api/recipes/from-entry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entry_id: entry.id }) }).catch(() => null);
              const j = await res?.json().catch(() => null);
              setBusy(false);
              if (res?.ok) router.push(`/cookbook/${j.id}`);
              else setError(j?.error ?? "Couldn't save the recipe.");
            }}
          >
            Save as recipe
          </button>
        )}
      </div>
    </div>
  );
}
