"use client";

import { ChevronLeft, ChevronRight, Timer, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { XpLine, type GameLine } from "../game/XpLine";
import type { RecipeRow } from "@/lib/recipes/server";

// Cooking mode (docs/11): big text, one step per screen, timers, screen kept awake.
// Finish → portions → leftovers → confetti + XP for the cook.
export function CookingMode({ r, servings, batchId }: { r: RecipeRow; servings: number; batchId?: string | null }) {
  const scale = servings / r.servings;
  const total = r.steps.length + 2; // ingredients, steps…, finish
  const [i, setI] = useState(0);
  const [timer, setTimer] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [portions, setPortions] = useState(String(servings));
  const [done, setDone] = useState<{ game: GameLine | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const touch = useRef<number | null>(null);

  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, []);
  useEffect(() => {
    if (!timer) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [timer]);
  const left = timer ? Math.max(0, Math.ceil((timer.until - now) / 1000)) : 0;

  const go = (d: number) => setI((x) => Math.max(0, Math.min(total - 1, x + d)));
  const step = i >= 1 && i <= r.steps.length ? r.steps[i - 1] : null;

  async function finish() {
    const p = Number(portions);
    if (!Number.isFinite(p) || p < 0) return setError("Portions: a number.");
    const res = await fetch(`/api/recipes/${r.id}/cooked`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ portions_made: p, batch_id: batchId ?? null }) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (!res?.ok) return setError(j?.error ?? "Couldn't save.");
    setDone({ game: j.game });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) import("canvas-confetti").then((m) => m.default({ particleCount: 120, spread: 70 }));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background pt-safe pb-safe"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      <div className="flex items-center justify-between px-4 py-2">
        <Link href={`/cookbook/${r.id}`} aria-label="Leave cooking mode" className="flex min-h-11 min-w-11 items-center justify-center text-muted">
          <X className="h-6 w-6" aria-hidden />
        </Link>
        <span className="truncate font-black">{r.title}</span>
        <span className="num text-sm text-muted">
          {Math.min(i + 1, total)}/{total}
        </span>
      </div>
      <div className="mx-4 h-2 overflow-hidden rounded-full bg-track">
        <div className="h-full rounded-full bg-kcal" style={{ width: `${((i + 1) / total) * 100}%` }} />
      </div>

      <div className="flex flex-1 flex-col justify-center gap-5 overflow-y-auto px-6 py-6">
        {i === 0 && (
          <>
            <h2 className="text-2xl">Ingredients · {servings} serving{servings === 1 ? "" : "s"}</h2>
            <ul className="flex flex-col gap-2 text-xl">
              {r.ingredients.map((g, k) => (
                <li key={k} className="flex justify-between gap-3">
                  <span>{g.name}</span>
                  <span className="num text-muted">{g.grams != null ? `${Math.round(g.grams * scale)} g` : g.qty_text}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {step && (
          <>
            <span className="num text-lg text-kcal-ink">Step {step.n}</span>
            <p className="text-[26px] leading-snug font-extrabold">{step.text}</p>
            {step.timer_sec ? (
              <button type="button" className="btn-primary flex min-h-16 items-center justify-center gap-2 bg-water text-xl text-[#082F49]" onClick={() => setTimer({ until: Date.now() + step.timer_sec! * 1000, total: step.timer_sec! })}>
                <Timer className="h-6 w-6" aria-hidden /> Start {Math.round(step.timer_sec / 60) || 1} min timer
              </button>
            ) : null}
          </>
        )}
        {i === total - 1 &&
          (done ? (
            <div className="flex flex-col items-center gap-4 text-center">
              <h2 className="text-3xl">Cooked!</h2>
              <p className="text-muted">{Number(portions) > 0 ? `${portions} portions are in Leftovers for both of you.` : "Enjoy."}</p>
              {done.game && <XpLine game={done.game} />}
              <Link href={`/cookbook/${r.id}`} className="btn-primary flex w-full items-center justify-center">
                Done
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <h2 className="text-2xl">How many portions?</h2>
              <p className="text-muted">They go to Leftovers so either of you can tap Ate it.</p>
              <input value={portions} onChange={(e) => setPortions(e.target.value)} inputMode="decimal" aria-label="Portions made" className="field text-center text-2xl" />
              {error && <p role="alert" className="text-danger">{error}</p>}
              <button type="button" className="btn-primary min-h-14 bg-kcal text-[#431407]" onClick={finish}>
                Finish cooking
              </button>
            </div>
          ))}
      </div>

      {timer && (
        <div className="mx-4 mb-2 flex items-center gap-3 rounded-2xl bg-water-tint p-3" role="timer">
          <Timer className="h-6 w-6 text-water-ink" aria-hidden />
          <span className="num flex-1 text-3xl text-water-ink">
            {left === 0 ? "Done!" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
          </span>
          <button type="button" aria-label="Stop timer" className="flex min-h-11 min-w-11 items-center justify-center text-muted" onClick={() => setTimer(null)}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
      <div className="flex gap-3 px-4 pb-4">
        <button type="button" disabled={i === 0} onClick={() => go(-1)} className="btn-secondary flex min-h-14 flex-1 items-center justify-center" aria-label="Previous step">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <button type="button" disabled={i === total - 1} onClick={() => go(1)} className="btn-primary flex min-h-14 flex-[2] items-center justify-center gap-1">
          Next <ChevronRight className="h-6 w-6" aria-hidden />
        </button>
      </div>
    </div>
  );
}
