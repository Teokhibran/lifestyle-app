"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { NUTRIENT_KEYS, NUTRIENT_LABELS } from "@/lib/entries";
import { slugify } from "@/lib/food-schema";
import { fmt, money } from "@/lib/format";

export type Food = {
  id: string;
  slug: string;
  name: string;
  serving: string | null;
  aliases: string[];
  cost: number | null;
  currency: string | null;
  source_default: "home" | "out" | null;
  times_used: number;
} & Record<(typeof NUTRIENT_KEYS)[number], number | null>;

const MAIN = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g"] as const;
const MORE = NUTRIENT_KEYS.filter((k) => !(MAIN as readonly string[]).includes(k));

export function matchesFood(f: Pick<Food, "name" | "slug" | "aliases">, q: string) {
  const s = q.trim().toLowerCase();
  return !s || [f.name, f.slug, ...(f.aliases ?? [])].some((x) => x.toLowerCase().includes(s));
}

// Settings → Saved foods: search, edit, delete, add.
export function FoodsManager({ foods, currency }: { foods: Food[]; currency: string }) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Food | "new" | null>(null);
  const list = useMemo(() => foods.filter((f) => matchesFood(f, q)), [foods, q]);

  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search saved foods"
        aria-label="Search saved foods"
        className="field"
      />
      {list.length === 0 ? (
        <p className="text-muted">{foods.length ? "No match." : "No saved foods yet. Claude saves a food the second time you log it."}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {list.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => setEditing(f)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{f.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {[f.serving, f.times_used ? `used ${f.times_used}x` : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-right text-sm tabular-nums">
                  {fmt(f.kcal)} kcal
                  <span className="block text-xs text-muted">
                    {fmt(f.protein_g)} g · {money(f.cost, f.currency ?? currency)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setEditing("new")} className="btn-secondary">
        + New saved food
      </button>
      {editing && <FoodSheet food={editing === "new" ? null : editing} currency={currency} onClose={() => setEditing(null)} />}
    </div>
  );
}

function FoodSheet({ food, currency, onClose }: { food: Food | null; currency: string; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {
      name: food?.name ?? "",
      slug: food?.slug ?? "",
      serving: food?.serving ?? "",
      aliases: (food?.aliases ?? []).join(", "),
      cost: food?.cost == null ? "" : String(food.cost),
      currency: food?.currency ?? currency,
      source_default: food?.source_default ?? "home",
    };
    for (const k of NUTRIENT_KEYS) init[k] = food?.[k] == null ? "" : String(food[k]);
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setD((x) => ({ ...x, [k]: e.target.value }));

  async function save() {
    const body: Record<string, unknown> = {
      name: d.name.trim(),
      slug: (d.slug.trim() || slugify(d.name)).toLowerCase(),
      serving: d.serving,
      aliases: d.aliases.split(/[,;|]/).map((s) => s.trim()).filter(Boolean),
      currency: d.currency,
      source_default: d.source_default,
    };
    if (!body.name) return setError("Name is empty.");
    for (const k of ["cost", ...NUTRIENT_KEYS]) {
      const raw = d[k].trim().replace(",", ".");
      if (raw === "") body[k] = null;
      else if (!Number.isFinite(Number(raw))) return setError(`${k} is not a number.`);
      else body[k] = Number(raw);
    }
    setBusy(true);
    setError(null);
    const res = await fetch(food ? `/api/foods/${food.id}` : "/api/foods", {
      method: food ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "Could not save.");
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!food) return;
    if (!confirm) return setConfirm(true);
    setBusy(true);
    const res = await fetch(`/api/foods/${food.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Could not delete.");
    onClose();
    router.refresh();
  }

  const num = (k: string, label: string) => (
    <label key={k} className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <input type="text" inputMode="decimal" value={d[k]} onChange={set(k)} placeholder="–" className="field w-full" />
    </label>
  );

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" style={{ bottom: "calc(0px - var(--bottom-gap, 0px))" }} onClick={onClose}>
      <div
        role="dialog"
        aria-label={food ? "Edit saved food" : "New saved food"}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[640px] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{food ? "Edit saved food" : "New saved food"}</h2>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 text-muted" aria-label="Close">
            ✕
          </button>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Name</span>
          <input type="text" value={d.name} onChange={set("name")} className="field" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Serving</span>
            <input type="text" value={d.serving} onChange={set("serving")} placeholder="100 g" className="field w-full" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Slug</span>
            <input
              type="text"
              value={d.slug}
              onChange={set("slug")}
              placeholder={slugify(d.name) || "auto"}
              autoCapitalize="none"
              className="field w-full"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Other names (comma-separated)</span>
          <input type="text" value={d.aliases} onChange={set("aliases")} className="field" />
        </label>
        <p className="text-sm text-muted">Per serving. Leave empty when unknown.</p>
        <div className="grid grid-cols-3 gap-2">
          {MAIN.map((k) => num(k, `${NUTRIENT_LABELS[k].label} (${NUTRIENT_LABELS[k].unit})`))}
          {num("cost", "Cost")}
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Currency</span>
            <input type="text" value={d.currency} onChange={set("currency")} autoCapitalize="characters" className="field w-full" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Usually</span>
            <select value={d.source_default} onChange={set("source_default")} className="field w-full">
              <option value="home">home</option>
              <option value="out">out</option>
            </select>
          </label>
        </div>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-accent">More nutrients</summary>
          <div className="grid grid-cols-3 gap-2">
            {MORE.map((k) => num(k, `${NUTRIENT_LABELS[k].label} (${NUTRIENT_LABELS[k].unit})`))}
          </div>
        </details>
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {food && (
            <button type="button" onClick={remove} disabled={busy} className="btn-secondary flex-1 text-red-600 dark:text-red-400">
              {confirm ? "Tap again to delete" : "Delete"}
            </button>
          )}
          <button type="button" onClick={save} disabled={busy} className="btn-primary flex-1">
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

