"use client";

import { Coins, Gift, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Item = { id: string; title: string; price_coins: number; added_by: string };
type Purchase = { id: string; title: string; user_id: string; at: string; coins: number };

// Reward shop (docs/10): household items, the buyer's own coins, shared history.
export function ShopView({ items, purchases, coins, names, meId }: { items: Item[]; purchases: Purchase[]; coins: number; names: Record<string, string>; meId: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", price: "" });
  const [msg, setMsg] = useState<string | null>(null);

  async function buy(id: string) {
    const r = await fetch(`/api/shop/${id}/buy`, { method: "POST" }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setConfirm(null);
    setMsg(r?.ok ? "Bought! Enjoy it." : (j?.error ?? "Couldn't buy it."));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="card flex items-center justify-between p-4">
        <span className="text-muted">Your coins</span>
        <span className="num flex items-center gap-1.5 text-2xl text-gold-ink">
          <Coins className="h-6 w-6" aria-hidden /> {coins}
        </span>
      </div>
      {msg && <p role="status" className="text-sm">{msg}</p>}
      <ul className="grid grid-cols-2 gap-2">
        {items.map((i) => (
          <li key={i.id} className="card flex flex-col gap-2 p-3">
            <span className="tile bg-gold-tint">
              <Gift className="h-6 w-6 text-gold-ink" aria-hidden />
            </span>
            <span className="font-black leading-tight">{i.title}</span>
            <span className="num text-sm text-gold-ink">{i.price_coins} coins</span>
            {confirm === i.id ? (
              <div className="flex gap-1">
                <button type="button" className="btn-primary min-h-10 flex-1 px-2 text-xs" onClick={() => buy(i.id)}>
                  Buy
                </button>
                <button type="button" className="btn-secondary min-h-10 px-2 text-xs" onClick={() => setConfirm(null)}>
                  No
                </button>
              </div>
            ) : (
              <button type="button" disabled={coins < i.price_coins} className="btn-primary min-h-10 bg-gold px-2 text-xs text-[#422006]" onClick={() => setConfirm(i.id)}>
                {coins < i.price_coins ? `${i.price_coins - coins} more` : "Buy"}
              </button>
            )}
            <button
              type="button"
              aria-label={`Remove ${i.title}`}
              className="self-end text-muted"
              onClick={async () => {
                await fetch(`/api/shop/${i.id}`, { method: "DELETE" });
                router.refresh();
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {!items.length && <p className="card p-4 text-sm text-muted">No rewards yet. Add real-life treats you both like, like a movie night or a sleep-in Sunday.</p>}
      <form
        className="card flex flex-col gap-2 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await fetch("/api/shop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: form.title, price_coins: Math.round(Number(form.price)) }) }).catch(() => null);
          const j = await r?.json().catch(() => null);
          if (!r?.ok) return setMsg(j?.error ?? "Couldn't add it.");
          setForm({ title: "", price: "" });
          router.refresh();
        }}
      >
        <h2 className="text-lg">+ Add reward</h2>
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Halal Guys night" aria-label="Reward" className="field" required />
        <input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="numeric" placeholder="300" aria-label="Price in coins" className="field" required />
        <button type="submit" className="btn-primary">
          Add
        </button>
      </form>
      {purchases.length > 0 && (
        <div className="card flex flex-col gap-1 p-4">
          <h2 className="text-lg">History</h2>
          {purchases.map((p) => (
            <div key={p.id} className="flex justify-between border-t-2 border-line py-1.5 text-sm">
              <span>
                {p.user_id === meId ? "You" : (names[p.user_id] ?? "Partner")} bought {p.title}
              </span>
              <span className="text-muted">{new Date(p.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">Coins come from quests, chests, bosses and badges. Food bought as a reward is still logged as food.</p>
    </div>
  );
}
