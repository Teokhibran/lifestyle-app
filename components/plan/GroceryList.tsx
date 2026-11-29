"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { money } from "@/lib/format";
import type { GroceryItem } from "@/lib/plan/groceries";

type Swap = { slot_id: string; date: string; slot: string; from: string; to: string; to_id: string; saves: number };

// Household grocery list (docs/06): by store, ticks (→ pantry), who it's for, total vs budget, cheaper swaps.
export function GroceryList({ week, items: start, total, budget, currency }: { week: string; items: GroceryItem[]; total: number; budget: number | null; currency: string }) {
  const router = useRouter();
  const [items, setItems] = useState(start);
  const [swaps, setSwaps] = useState<Swap[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const stores = [...new Set(items.map((i) => i.store))];

  async function tick(i: GroceryItem) {
    const checked = !i.checked;
    setItems((xs) => xs.map((x) => (x.name === i.name ? { ...x, checked } : x)));
    const r = await fetch(`/api/grocery/${week}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: i.name, checked }) }).catch(() => null);
    if (!r?.ok) {
      setItems((xs) => xs.map((x) => (x.name === i.name ? { ...x, checked: !checked } : x)));
      setMsg("Couldn't save the tick.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex items-center justify-between p-4">
        <div>
          <div className="text-[13px] text-muted">Estimated total</div>
          <div className={`num text-2xl ${budget != null && total > budget ? "text-danger" : "text-gold-ink"}`}>{money(total, currency)}</div>
        </div>
        {budget != null && <div className="text-right text-sm text-muted">of {money(budget, currency)} budget{total > budget ? " · over" : ""}</div>}
      </div>
      {!items.length && <p className="card p-4 text-muted">Nothing to buy yet. Add recipes to the board (yours or your partner&apos;s) and the list fills in.</p>}
      {stores.map((st) => (
        <div key={st} className="card flex flex-col gap-1 p-4">
          <h2 className="text-lg">{st}</h2>
          {items
            .filter((i) => i.store === st)
            .map((i) => (
              <label key={i.name} className="flex min-h-11 items-center gap-3 border-t-2 border-line py-1.5">
                <input type="checkbox" checked={i.checked} onChange={() => tick(i)} className="h-[22px] w-[22px] accent-[var(--protein)]" />
                <span className={`min-w-0 flex-1 ${i.checked ? "text-muted line-through" : ""}`}>
                  {i.name} <span className="text-[13px] text-muted">· {i.amount_text}</span>
                  <span className="block text-xs text-muted">for {i.from_users.join(", ")}</span>
                </span>
                <span className="num text-sm">{i.est_price != null ? money(i.est_price, currency) : "–"}</span>
              </label>
            ))}
        </div>
      ))}
      <button
        type="button"
        className="btn-secondary"
        onClick={async () => {
          const r = await fetch(`/api/grocery/${week}/swaps`, { method: "POST" }).then((x) => x.json()).catch(() => null);
          setSwaps(r?.swaps ?? []);
        }}
      >
        Cheaper swaps
      </button>
      {swaps && (
        <div className="card flex flex-col gap-2 p-4">
          {!swaps.length && <p className="text-sm text-muted">No cheaper recipe with similar protein for your planned meals.</p>}
          {swaps.map((s) => (
            <div key={s.slot_id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">
                {new Date(`${s.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" })} {s.slot}: {s.from} → <strong>{s.to}</strong> <span className="text-protein-ink">saves {money(s.saves, currency)}</span>
              </span>
              <button
                type="button"
                className="btn-primary min-h-10 px-3 text-xs"
                onClick={async () => {
                  const r = await fetch(`/api/board/slots/${s.slot_id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ recipe_id: s.to_id }) }).catch(() => null);
                  if (r?.ok) {
                    setSwaps((xs) => xs?.filter((x) => x.slot_id !== s.slot_id) ?? null);
                    router.refresh();
                  }
                }}
              >
                Swap
              </button>
            </div>
          ))}
        </div>
      )}
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      <p className="text-xs text-muted">Both boards feed this list; ticked items go to the pantry. The receipt photo in the Log still logs what you spent.</p>
    </div>
  );
}
