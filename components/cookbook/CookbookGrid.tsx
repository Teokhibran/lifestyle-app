"use client";

import { Camera, Clapperboard, Link2, PenLine, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RecipeCard, n } from "./RecipeCard";
import type { RecipeRow } from "@/lib/recipes/server";

const CHIPS: Array<{ key: string; label: string; test: (r: RecipeRow) => boolean }> = [
  { key: "protein", label: "High protein", test: (r) => (n(r.per_serving?.protein_g) ?? 0) >= 35 || r.tags.includes("high-protein") },
  { key: "batch", label: "Batch", test: (r) => r.tags.includes("batch") || r.servings >= 3 },
  { key: "breakfast", label: "Breakfast", test: (r) => r.tags.includes("breakfast") },
  { key: "cheap", label: "Under $3", test: (r) => (n(r.per_serving?.cost) ?? 99) < 3 },
  { key: "quick", label: "Quick", test: (r) => r.tags.includes("quick") || ((r.prep_min ?? 99) + (r.cook_min ?? 0) <= 20 && r.prep_min != null) },
  { key: "fav", label: "Favourites", test: (r) => !!r.is_favourite || (r.rating ?? 0) >= 4 },
  { key: "new", label: "New", test: (r) => Date.now() - new Date(r.created_at).getTime() < 14 * 864e5 },
];

const IMPORTS = [
  { href: "/cookbook/import?via=link", label: "Link", Icon: Link2, tint: "bg-accent-tint", ink: "text-link" },
  { href: "/cookbook/import?via=video", label: "Video", Icon: Clapperboard, tint: "bg-train-tint", ink: "text-train-ink" },
  { href: "/cookbook/import?via=photo", label: "Photo", Icon: Camera, tint: "bg-water-tint", ink: "text-water-ink" },
  { href: "/cookbook/import?via=ideas", label: "Ideas", Icon: Sparkles, tint: "bg-gold-tint", ink: "text-gold-ink" },
];

export function CookbookGrid({ recipes }: { recipes: RecipeRow[] }) {
  const [q, setQ] = useState("");
  const [on, setOn] = useState<string[]>([]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return recipes.filter(
      (r) =>
        (!t || r.title.toLowerCase().includes(t) || r.ingredients.some((i) => i.name.includes(t)) || r.tags.some((x) => x.includes(t))) &&
        on.every((k) => CHIPS.find((c) => c.key === k)!.test(r)),
    );
  }, [recipes, q, on]);

  return (
    <div className="flex flex-col gap-3.5">
      <label className="flex h-[50px] items-center gap-2 rounded-2xl border-2 border-line bg-card px-3">
        <Search className="h-5 w-5 text-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recipes or ingredients" aria-label="Search recipes" className="min-w-0 flex-1 bg-transparent text-base outline-none" />
      </label>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filters">
        {CHIPS.map((c) => {
          const active = on.includes(c.key);
          return (
            <button key={c.key} type="button" aria-pressed={active} onClick={() => setOn((o) => (active ? o.filter((x) => x !== c.key) : [...o, c.key]))} className={`min-h-11 shrink-0 rounded-full border-2 px-3.5 text-sm font-extrabold ${active ? "border-accent bg-accent text-white" : "border-line bg-card"}`}>
              {c.label}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {IMPORTS.map((it) => (
          <Link key={it.label} href={it.href} className="card press flex flex-col items-center gap-1.5 px-1 py-2.5 text-[13px] font-black">
            <span className={`flex h-[38px] w-[38px] items-center justify-center rounded-xl ${it.tint}`}>
              <it.Icon className={`h-5 w-5 ${it.ink}`} strokeWidth={2.5} aria-hidden />
            </span>
            {it.label}
          </Link>
        ))}
      </div>
      <Link href="/cookbook/import?via=manual" className="flex items-center gap-1.5 self-start text-sm text-link">
        <PenLine className="h-4 w-4" aria-hidden /> Add one by hand
      </Link>
      {shown.length ? (
        <div className="grid grid-cols-2 gap-2.5">
          {shown.map((r, i) => (
            <RecipeCard key={r.id} r={r} i={i} />
          ))}
        </div>
      ) : (
        <p className="card p-4 text-muted">{recipes.length ? "Nothing matches. Clear a filter." : "No recipes yet. Add one with a link, video, photo or idea."}</p>
      )}
    </div>
  );
}
