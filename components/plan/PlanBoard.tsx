"use client";

import { Check, Lock, LockOpen, Plus, Shuffle, Sparkles, UtensilsCrossed, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { XpLine, type GameLine } from "../game/XpLine";
import { money } from "@/lib/format";
import { kcalRange } from "@/lib/game/levels";
import type { BoardRecipe, Leftover, Slot } from "@/lib/plan/server";

const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
type SlotName = (typeof SLOTS)[number];
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const DAYNAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const n = (v: unknown) => (typeof v === "number" ? v : null);

type Props = {
  week: string;
  days: string[];
  today: string;
  slots: Slot[];
  recipes: BoardRecipe[];
  leftovers: Leftover[];
  batches: Array<{ id: string; recipe_id: string | null; cook_date: string | null; portions_planned: number }>;
  targets: { kcal: number; protein: number };
  sessions: Record<string, string>;
  currency: string;
  addRecipe: string | null;
  locked: boolean;
};

function numbers(s: Slot, by: Map<string, BoardRecipe>) {
  if (s.recipe_id) {
    const ps = by.get(s.recipe_id)?.per_serving ?? {};
    return { kcal: (n(ps.kcal) ?? 0) * s.servings, protein: (n(ps.protein_g) ?? 0) * s.servings, cost: s.kind === "leftover" ? 0 : (n(ps.cost) ?? 0) * s.servings };
  }
  return { kcal: n(s.est?.kcal) ?? 0, protein: n(s.est?.protein_g) ?? 0, cost: n(s.est?.cost) ?? 0 };
}

// Personal week board (docs/06 Plan): day strip, one column per day with snap scrolling, slot cards.
export function PlanBoard(p: Props) {
  const router = useRouter();
  const by = useMemo(() => new Map(p.recipes.map((r) => [r.id, r])), [p.recipes]);
  const startDay = Math.max(0, p.days.indexOf(p.today));
  const [day, setDay] = useState(startDay);
  // From a recipe's "Add to plan": open the sheet on today's (or Sunday's) dinner with that recipe ready.
  const [sheet, setSheet] = useState<{ date: string; slot: SlotName; current: Slot | null } | null>(() => (p.addRecipe ? { date: p.days[startDay], slot: "dinner", current: null } : null));
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [game, setGame] = useState<GameLine | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current?.children[startDay] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest", inline: "start" });
  }, [startDay]);

  const call = async (label: string, url: string, method: string, body?: unknown) => {
    setBusy(label);
    setMsg(null);
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setMsg(j?.error ?? "Couldn't save. Check the connection.");
      return null;
    }
    if (j?.game) setGame(j.game);
    router.refresh();
    return j;
  };

  const goto = (i: number) => {
    setDay(i);
    (scroller.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  };
  const range = kcalRange(p.targets.kcal);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between" role="tablist" aria-label="Days">
        {p.days.map((d, i) => {
          const has = p.slots.filter((s) => s.date === d);
          const t = has.reduce((a, s) => a + numbers(s, by).kcal, 0);
          const dot = !has.length ? "var(--track)" : t >= range.low && t <= range.high ? "var(--protein)" : "var(--kcal)";
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={day === i}
              aria-label={`${DAYNAME[i]} ${d}, ${has.length} planned`}
              onClick={() => goto(i)}
              className={`flex h-14 w-11 flex-col items-center justify-center gap-1 rounded-[14px] border-2 border-b-4 text-[13px] font-black ${day === i ? "border-accent-edge bg-accent text-white" : "border-line bg-card"}`}
            >
              {LETTER[i]}
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: day === i ? "#fff" : dot }} />
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <button type="button" disabled={!!busy || p.locked} className="btn-primary flex flex-1 items-center justify-center gap-1.5" onClick={() => call("fill", `/api/board/${p.week}/fill`, "POST", {})}>
          <Sparkles className="h-5 w-5" aria-hidden /> {busy === "fill" ? "Filling…" : "Fill my week"}
        </button>
        <button type="button" disabled={!!busy || p.locked} aria-label="Reshuffle unlocked" className="btn-secondary flex items-center gap-1.5" onClick={() => call("shuffle", `/api/board/${p.week}/fill`, "POST", { reshuffleSeed: Math.floor(Math.random() * 1e6) })}>
          <Shuffle className="h-5 w-5" aria-hidden /> Reshuffle
        </button>
      </div>
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      {game && <XpLine game={game} />}

      <div ref={scroller} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1" onScroll={(e) => {
        const el = e.currentTarget;
        const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1;
        const i = Math.round(el.scrollLeft / (w + 12));
        if (i !== day && i >= 0 && i < 7) setDay(i);
      }}>
        {p.days.map((d, i) => {
          const daySlots = p.slots.filter((s) => s.date === d);
          const tot = daySlots.reduce((a, s) => {
            const x = numbers(s, by);
            return { kcal: a.kcal + x.kcal, protein: a.protein + x.protein };
          }, { kcal: 0, protein: 0 });
          const sess = p.sessions[d];
          return (
            <div key={d} className="flex w-[84%] max-w-[420px] shrink-0 snap-start flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <span className="text-[19px] font-black">{DAYNAME[i]}</span>
                <span className="text-[13px] text-muted">
                  {sess && sess !== "rest" ? `${sess.charAt(0).toUpperCase()}${sess.slice(1)} day` : "Rest day"}
                  {daySlots.some((s) => s.kind === "free_food") ? " · free food" : ""}
                </span>
              </div>
              {SLOTS.map((slot) => {
                const here = daySlots.filter((s) => s.slot === slot);
                return (
                  <div key={slot} className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-black tracking-wider text-muted uppercase">{slot}</span>
                    {here.map((s) => (
                      <SlotCard key={s.id} s={s} r={s.recipe_id ? by.get(s.recipe_id) : undefined} batch={p.batches.find((b) => b.id === s.batch_id)} currency={p.currency} onOpen={() => setSheet({ date: d, slot, current: s })} />
                    ))}
                    {!here.length && (
                      <button type="button" disabled={p.locked} onClick={() => setSheet({ date: d, slot, current: null })} className="flex min-h-14 items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line text-sm font-extrabold text-muted">
                        <Plus className="h-4 w-4" aria-hidden /> Add
                      </button>
                    )}
                  </div>
                );
              })}
              <div className="card flex flex-col gap-2 p-3.5">
                <Row label="Calories" value={`${Math.round(tot.kcal).toLocaleString("en-US")} / ${p.targets.kcal.toLocaleString("en-US")}`} share={tot.kcal / p.targets.kcal} fill={tot.kcal > range.high ? "var(--danger)" : "var(--kcal)"} ink="var(--kcal-ink)" />
                <Row label="Protein" value={`${Math.round(tot.protein)} / ${p.targets.protein} g`} share={tot.protein / p.targets.protein} fill="var(--protein)" ink="var(--protein-ink)" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Link href={`/plan/groceries?week=${p.week}`} className="btn-secondary flex items-center justify-center">
          Grocery list
        </Link>
        <button type="button" disabled={!!busy || p.locked} className="btn-primary bg-gold text-[#422006]" onClick={() => call("lock", `/api/board/${p.week}/lock`, "POST")}>
          {p.locked ? "Week locked" : "Lock week · +60"}
        </button>
      </div>

      {sheet && (
        <SlotSheet
          {...sheet}
          recipes={p.recipes}
          leftovers={p.leftovers}
          batches={p.batches}
          by={by}
          addRecipe={p.addRecipe}
          onClose={() => setSheet(null)}
          act={async (label, url, method, body) => {
            const r = await call(label, url, method, body);
            if (r) setSheet(null);
            return r;
          }}
        />
      )}
    </div>
  );
}

function Row({ label, value, share, fill, ink }: { label: string; value: string; share: number; fill: string; ink: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-[13px]">
        <span>{label}</span>
        <span className="num" style={{ color: ink }}>{value}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-track">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, share * 100)}%`, background: fill }} />
      </div>
    </div>
  );
}

function SlotCard({ s, r, batch, currency, onOpen }: { s: Slot; r?: BoardRecipe; batch?: { portions_planned: number; cook_date: string | null }; currency: string; onOpen: () => void }) {
  const eaten = !!s.eaten_entry_id;
  const ps = r?.per_serving ?? {};
  const kcal = r ? (n(ps.kcal) ?? 0) * s.servings : n(s.est?.kcal);
  const prot = r ? (n(ps.protein_g) ?? 0) * s.servings : n(s.est?.protein_g);
  const cost = r ? (s.kind === "leftover" ? null : (n(ps.cost) ?? null)) : n(s.est?.cost);
  const fixed = s.kind === "free_food" || s.kind === "eat_out";
  const title = r?.title ?? s.label ?? (s.kind === "free_food" ? "Free food" : "Eat out");
  const tag = s.kind === "leftover" ? "leftover" : batch ? `batch of ${batch.portions_planned}${batch.cook_date ? ` · cook ${new Date(`${batch.cook_date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" })}` : ""}` : s.servings !== 1 ? `×${s.servings}` : "";
  return (
    <button type="button" onClick={onOpen} className={`press flex items-center gap-2.5 rounded-2xl border-2 bg-card p-3 text-left ${eaten ? "card-done" : fixed ? "border-dashed border-line" : "border-line border-b-4"}`}>
      <span className={`tile ${eaten ? "bg-protein" : fixed ? "bg-water-tint" : "bg-kcal-tint"}`}>
        {eaten ? <Check className="h-6 w-6 text-white" strokeWidth={3} aria-hidden /> : <UtensilsCrossed className={`h-5 w-5 ${fixed ? "text-water-ink" : "text-kcal-ink"}`} aria-hidden />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-black">{title}</span>
        <span className="truncate text-[13px] text-muted">
          {r?.numbers_pending ? "numbers pending" : `${fixed ? "~" : ""}${Math.round(kcal ?? 0)} kcal · ${fixed ? "~" : ""}${Math.round(prot ?? 0)} g`}
          {cost != null ? ` · ${money(cost * (r ? s.servings : 1), currency)}` : ""}
          {tag ? ` · ${tag}` : ""}
        </span>
      </span>
      {eaten ? <span className="text-[13px] font-black text-protein-ink">EATEN</span> : s.locked ? <Lock className="h-4 w-4 text-muted" aria-label="locked" /> : null}
    </button>
  );
}

function SlotSheet(o: {
  date: string;
  slot: SlotName;
  current: Slot | null;
  recipes: BoardRecipe[];
  leftovers: Leftover[];
  batches: Array<{ id: string; recipe_id: string | null; portions_planned: number }>;
  by: Map<string, BoardRecipe>;
  addRecipe: string | null;
  onClose: () => void;
  act: (label: string, url: string, method: string, body?: unknown) => Promise<unknown>;
}) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"pick" | "fixed">("pick");
  const [fixed, setFixed] = useState({ kind: "free_food" as "free_food" | "eat_out", label: "", kcal: "700", protein: "40", cost: "" });
  const [batch, setBatch] = useState(false);
  const [suggest, setSuggest] = useState<Array<{ recipe_id: string; servings: number; title?: string }> | null>(null);
  const s = o.current;
  const base = { date: o.date, slot: o.slot };

  useEffect(() => {
    if (s) return;
    fetch(`/api/board/suggest?date=${o.date}&slot=${o.slot}`).then((r) => r.json()).then((j) => setSuggest(j.options ?? [])).catch(() => setSuggest([]));
  }, [s, o.date, o.slot]);

  const shown = o.recipes.filter((r) => !q.trim() || r.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30);
  const pick = (recipe_id: string, servings = 1) => o.act("add", "/api/board/slots", "POST", { ...base, kind: "recipe", recipe_id, servings, ...(batch ? { batchPortions: Math.max(2, Math.min(4, Math.round(o.by.get(recipe_id)?.servings ?? 4))) } : {}) });

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" onClick={o.onClose}>
      <div role="dialog" aria-label={`${o.slot} on ${o.date}`} onClick={(e) => e.stopPropagation()} className="flex max-h-[88dvh] w-full max-w-[640px] flex-col gap-3 overflow-y-auto rounded-t-[24px] bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 className="text-lg capitalize">
            {o.slot} · {new Date(`${o.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })}
          </h2>
          <button type="button" aria-label="Close" onClick={o.onClose} className="flex min-h-11 min-w-11 items-center justify-center text-muted">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {s ? (
          <div className="flex flex-col gap-2">
            <div className="card p-3 font-black">{(s.recipe_id && o.by.get(s.recipe_id)?.title) || s.label || "Planned meal"}</div>
            {!s.eaten_entry_id && (
              <>
                <button type="button" className="btn-primary bg-protein text-[#052E16]" onClick={() => o.act("eat", `/api/board/slots/${s.id}/eaten`, "POST", {})}>
                  Ate it
                </button>
                <Link
                  href={`/log?prefill=${encodeURIComponent(`Ate ${(s.recipe_id && o.by.get(s.recipe_id)?.title) || s.label || "the planned meal"} for ${o.slot}, but `)}`}
                  className="btn-secondary flex items-center justify-center"
                >
                  Ate it, but…
                </Link>
              </>
            )}
            {s.recipe_id && (
              <Link href={`/cookbook/${s.recipe_id}`} className="btn-secondary flex items-center justify-center">
                Open recipe
              </Link>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-secondary flex items-center justify-center gap-1.5" onClick={() => o.act("lock", `/api/board/slots/${s.id}`, "PATCH", { locked: !s.locked })}>
                {s.locked ? <LockOpen className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />} {s.locked ? "Unlock" : "Lock"}
              </button>
              <button type="button" className="btn-secondary text-danger" onClick={() => o.act("clear", `/api/board/slots/${s.id}`, "DELETE")}>
                Clear
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1" role="tablist">
              {(["pick", "fixed"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-11 rounded-xl font-black ${tab === t ? "bg-card" : "text-muted"}`}>
                  {t === "pick" ? "Cookbook" : "Free food / eat out"}
                </button>
              ))}
            </div>
            {tab === "pick" ? (
              <>
                {o.addRecipe && o.by.get(o.addRecipe) && (
                  <button type="button" className="btn-primary" onClick={() => pick(o.addRecipe!)}>
                    Add {o.by.get(o.addRecipe)!.title}
                  </button>
                )}
                {o.leftovers.length > 0 && (o.slot === "lunch" || o.slot === "dinner") && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[13px] text-muted">Leftovers at home</span>
                    {o.leftovers.map((l) => (
                      <button key={l.id} type="button" className="card press flex justify-between p-3 text-left" onClick={() => o.act("add", "/api/board/slots", "POST", { ...base, kind: "leftover", recipe_id: l.recipe_id, leftover_id: l.id, servings: 1 })}>
                        <span className="font-black">{l.label}</span>
                        <span className="text-sm text-muted">×{l.portions_left}</span>
                      </button>
                    ))}
                  </div>
                )}
                {suggest && suggest.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[13px] text-muted">Fits today</span>
                    {suggest.map((x) => (
                      <button key={x.recipe_id} type="button" className="card card-busy press flex justify-between p-3 text-left" onClick={() => pick(x.recipe_id, x.servings)}>
                        <span className="font-black">{x.title}</span>
                        <span className="text-sm text-muted">{x.servings !== 1 ? `×${x.servings}` : ""}</span>
                      </button>
                    ))}
                  </div>
                )}
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
                  Batch: cook once, put it on the next days too
                </label>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the cookbook" aria-label="Search the cookbook" className="field" />
                <ul className="flex flex-col gap-1.5">
                  {shown.map((r) => (
                    <li key={r.id}>
                      <button type="button" className="card press flex w-full items-center justify-between gap-2 p-3 text-left" onClick={() => pick(r.id)}>
                        <span className="min-w-0 truncate font-black">{r.title}</span>
                        <span className="shrink-0 text-[13px] text-muted">
                          {n(r.per_serving?.kcal) == null ? "–" : Math.round(n(r.per_serving?.kcal)!)} kcal · {n(r.per_serving?.protein_g) == null ? "–" : Math.round(n(r.per_serving?.protein_g)!)} g
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <Link href="/cookbook/import?via=ideas" className="text-sm text-link">
                  New idea (Claude) ›
                </Link>
              </>
            ) : (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));
                  o.act("add", "/api/board/slots", "POST", {
                    ...base,
                    kind: fixed.kind,
                    label: fixed.label.trim() || (fixed.kind === "free_food" ? "Free food" : "Eat out"),
                    est: { kcal: num(fixed.kcal), protein_g: num(fixed.protein), cost: fixed.kind === "free_food" ? 0 : num(fixed.cost) },
                  });
                }}
              >
                <div className="grid grid-cols-2 gap-1" role="group" aria-label="Kind">
                  {(["free_food", "eat_out"] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={fixed.kind === k} onClick={() => setFixed({ ...fixed, kind: k })} className={`min-h-11 rounded-xl font-black ${fixed.kind === k ? "bg-accent text-white" : "bg-surface-2"}`}>
                      {k === "free_food" ? "Free food" : "Eat out"}
                    </button>
                  ))}
                </div>
                <input value={fixed.label} onChange={(e) => setFixed({ ...fixed, label: e.target.value })} placeholder={fixed.kind === "free_food" ? "Campus lunch" : "Halal Guys, 1/3 order"} aria-label="Label" className="field" />
                <div className="grid grid-cols-3 gap-2">
                  <input value={fixed.kcal} onChange={(e) => setFixed({ ...fixed, kcal: e.target.value })} inputMode="decimal" aria-label="Estimated kcal" placeholder="kcal" className="field" />
                  <input value={fixed.protein} onChange={(e) => setFixed({ ...fixed, protein: e.target.value })} inputMode="decimal" aria-label="Estimated protein" placeholder="protein g" className="field" />
                  {fixed.kind === "eat_out" && <input value={fixed.cost} onChange={(e) => setFixed({ ...fixed, cost: e.target.value })} inputMode="decimal" aria-label="Cost" placeholder="cost" className="field" />}
                </div>
                <button type="submit" className="btn-primary">
                  Add card
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
