"use client";

import { AlertTriangle, ChefHat, Heart, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { XpLine, type GameLine } from "../game/XpLine";
import { n } from "./RecipeCard";
import { money } from "@/lib/format";
import type { Flag } from "@/lib/recipes/rules";
import type { RecipeRow } from "@/lib/recipes/server";

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
const defaultMeal = () => {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 21 ? "dinner" : "snack";
};

// Recipe page (docs/06): photo, macros, your swaps, servings stepper, ingredients, steps, Cook / Log as eaten.
export function RecipeView({ r, flags }: { r: RecipeRow; flags: Flag[] }) {
  const router = useRouter();
  const [servings, setServings] = useState(r.servings);
  const [have, setHave] = useState<number[]>([]);
  const [rating, setRating] = useState(r.rating ?? 0);
  const [fav, setFav] = useState(!!r.is_favourite);
  const [eat, setEat] = useState<{ meal: string; servings: number } | null>(null);
  const [game, setGame] = useState<GameLine | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const ps = r.per_serving ?? {};
  const scale = servings / r.servings;
  const cur = typeof ps.currency === "string" ? ps.currency : "USD";

  const rate = (body: Record<string, unknown>) => fetch(`/api/recipes/${r.id}/rating`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

  async function logIt() {
    if (!eat) return;
    const res = await fetch(`/api/recipes/${r.id}/eaten`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(eat) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (!res?.ok) return setMsg(j?.error ?? "Couldn't log it.");
    setEat(null);
    setGame(j.game);
    setMsg(`Logged ${eat.servings} serving${eat.servings === 1 ? "" : "s"} for ${eat.meal}.`);
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="card overflow-hidden">
        <div className="flex h-44 items-center justify-center bg-kcal-tint">
          {r.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- external thumbnails and signed links
            <img src={r.image} alt="" className="h-full w-full object-cover" />
          ) : (
            <ChefHat className="h-12 w-12 text-muted" aria-hidden />
          )}
        </div>
        <div className="flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-2xl leading-tight">{r.title}</h1>
            <button
              type="button"
              aria-label={fav ? "Remove from favourites" : "Add to favourites"}
              aria-pressed={fav}
              className="flex min-h-11 min-w-11 items-center justify-center"
              onClick={() => {
                setFav(!fav);
                rate({ is_favourite: !fav });
              }}
            >
              <Heart className={`h-6 w-6 ${fav ? "fill-[var(--train)] text-train-ink" : "text-muted"}`} aria-hidden />
            </button>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            {r.numbers_pending ? (
              <span className="rounded-full bg-gold-tint px-3 py-1 text-gold-ink">Numbers pending</span>
            ) : (
              <>
                <span className="rounded-full bg-kcal-tint px-3 py-1 text-kcal-ink">{n(ps.kcal) == null ? "–" : Math.round(n(ps.kcal)!)} kcal</span>
                <span className="rounded-full bg-protein-tint px-3 py-1 text-protein-ink">{n(ps.protein_g) == null ? "–" : Math.round(n(ps.protein_g)!)} g protein</span>
              </>
            )}
            {n(ps.cost) != null && <span className="rounded-full bg-gold-tint px-3 py-1 text-gold-ink">{money(n(ps.cost), cur)}</span>}
            <span className="rounded-full bg-surface-2 px-3 py-1">per serving</span>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                type="button"
                aria-label={`${s} star${s > 1 ? "s" : ""}`}
                aria-pressed={rating >= s}
                className={`min-h-11 min-w-9 text-2xl ${rating >= s ? "text-gold-ink" : "text-line"}`}
                onClick={() => {
                  setRating(s);
                  rate({ rating: s });
                }}
              >
                ★
              </button>
            ))}
            <span className="ml-1 text-xs text-muted">{r.times_cooked ? `cooked ${r.times_cooked}×` : ""}</span>
          </div>
        </div>
      </div>

      {flags.length > 0 && (
        <div className="card card-boss flex flex-col gap-1 p-4 text-sm">
          <span className="flex items-center gap-1.5 font-black text-kcal-ink">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Fits your rules with these swaps
          </span>
          {flags.map((f) => (
            <span key={f.ingredient}>
              {f.ingredient} → {f.swap}
            </span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Link href={`/plan?add=${r.id}`} className="btn-secondary flex items-center justify-center px-2 text-[13px]">
          Add to plan
        </Link>
        <Link href={`/cookbook/${r.id}/cook?servings=${servings}`} className="btn-primary flex items-center justify-center bg-kcal px-2 text-[13px] text-[#431407]">
          Cook
        </Link>
        <button type="button" className="btn-primary bg-protein px-2 text-[13px] text-[#052E16]" onClick={() => setEat({ meal: defaultMeal(), servings: 1 })}>
          Log eaten
        </button>
      </div>
      {eat && (
        <div className="card card-done flex flex-col gap-2 p-4">
          <div className="grid grid-cols-4 gap-1" role="group" aria-label="Meal">
            {MEALS.map((m) => (
              <button key={m} type="button" aria-pressed={eat.meal === m} onClick={() => setEat({ ...eat, meal: m })} className={`min-h-11 rounded-xl text-sm capitalize ${eat.meal === m ? "bg-accent text-white" : "bg-surface-2"}`}>
                {m}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span>Servings</span>
            <span className="flex items-center gap-2">
              <button type="button" aria-label="Fewer servings" className="btn-secondary px-3" onClick={() => setEat({ ...eat, servings: Math.max(0.5, eat.servings - 0.5) })}>
                <Minus className="h-4 w-4" aria-hidden />
              </button>
              <span className="num w-10 text-center">{eat.servings}</span>
              <button type="button" aria-label="More servings" className="btn-secondary px-3" onClick={() => setEat({ ...eat, servings: eat.servings + 0.5 })}>
                <Plus className="h-4 w-4" aria-hidden />
              </button>
            </span>
          </div>
          <button type="button" className="btn-primary" onClick={logIt}>
            Log it (no Claude)
          </button>
        </div>
      )}
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      {game && <XpLine game={game} />}

      <div className="card flex flex-col gap-2 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg">Ingredients</h2>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Fewer servings" className="btn-secondary min-h-10 px-2.5" onClick={() => setServings((s) => Math.max(1, s - 1))}>
              <Minus className="h-4 w-4" aria-hidden />
            </button>
            <span className="num text-sm">{servings} serv.</span>
            <button type="button" aria-label="More servings" className="btn-secondary min-h-10 px-2.5" onClick={() => setServings((s) => s + 1)}>
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </span>
        </div>
        <ul className="flex flex-col">
          {r.ingredients.map((i, k) => (
            <li key={k}>
              <label className="flex min-h-11 items-center gap-3 border-t-2 border-line py-1.5">
                <input type="checkbox" checked={have.includes(k)} onChange={() => setHave((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]))} className="h-5 w-5 accent-[var(--accent)]" />
                <span className={`flex-1 ${have.includes(k) ? "text-muted line-through" : ""}`}>{i.name}</span>
                <span className="num text-sm text-muted">{i.grams != null ? `${i.approx ? "~" : ""}${Math.round(i.grams * scale)} g` : i.qty_text}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div className="card flex flex-col gap-2 p-4">
        <h2 className="text-lg">Steps</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          {r.steps.map((s) => (
            <li key={s.n}>{s.text}</li>
          ))}
        </ol>
      </div>
      {r.changes?.length > 0 && (
        <details className="card p-4 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-link">What was changed when it was saved</summary>
          <ul className="list-disc pl-5">
            {r.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </details>
      )}
      {r.source_url && (
        <a href={r.source_url} target="_blank" rel="noreferrer" className="truncate text-sm text-link">
          Source: {r.source_url}
        </a>
      )}
      <button
        type="button"
        className="mb-4 self-center text-sm text-muted"
        onClick={async () => {
          if (!confirm("Remove this recipe from the cookbook for both of you?")) return;
          await fetch(`/api/recipes/${r.id}`, { method: "DELETE" });
          router.push("/cookbook");
        }}
      >
        Remove from cookbook
      </button>
    </div>
  );
}
