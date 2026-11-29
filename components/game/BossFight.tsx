"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Who = { name: string; sessionsDone: number; proteinDays: number; kcalDays: number; weighIns: number; fullLogDays: number; hits: number };
type Boss = { name: string; pct: number; damage: Record<string, number>; by_user: Record<string, Who>; result: "win" | "lose" | null; loot: string | null };

const ATTACKS: Array<[string, string, (w: Who) => string]> = [
  ["training", "Training", (w) => `${w.sessionsDone} sessions`],
  ["protein", "Protein", (w) => `${w.proteinDays} days`],
  ["kcal", "Calories", (w) => `${w.kcalDays} days`],
  ["budget", "Budget", () => ""],
  ["data", "Weigh-ins + logs", (w) => `${Math.min(1, w.weighIns)} + ${w.fullLogDays}`],
];

// Wrap → boss fight result (docs/06), before the 6-line summary: HP drains attack by attack, win/lose, loot, XP.
export function BossFight({ week, onClose }: { week: string; onClose: () => void }) {
  const [data, setData] = useState<{ boss: Boss | null; weekXp: number } | null>(null);
  const [step, setStep] = useState(0);
  const reduce = useReducedMotion();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    fetch(`/api/game/boss?week=${week}`)
      .then((r) => r.json())
      .then((j) => (j?.boss ? setData(j) : close.current()))
      .catch(() => close.current());
  }, [week]);
  useEffect(() => {
    if (!data?.boss || step > ATTACKS.length) return;
    const t = window.setTimeout(() => setStep((s) => s + 1), reduce ? 0 : step === 0 ? 500 : 700);
    return () => window.clearTimeout(t);
  }, [data, step, reduce]);
  useEffect(() => {
    if (data?.boss?.result === "win" && step > ATTACKS.length && !reduce) import("canvas-confetti").then((m) => m.default({ particleCount: 160, spread: 90 }));
  }, [data, step, reduce]);

  if (!data?.boss) return null;
  const b = data.boss;
  const dealt = ATTACKS.slice(0, step).reduce((a, [k]) => a + (b.damage[k] ?? 0) * 20, 0);
  const hp = Math.max(0, 100 - dealt);
  const people = Object.values(b.by_user);
  const done = step > ATTACKS.length;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-[#1E1B4B]/95 p-5 text-white" role="dialog" aria-modal="true" aria-label={`Boss fight: ${b.name}`}>
      <Swords className="h-10 w-10 text-[#FDBA74]" aria-hidden />
      <h2 className="text-center text-2xl font-black">{b.name}</h2>
      <div className="w-full max-w-sm">
        <div className="mb-1 flex justify-between text-sm">
          <span>HP</span>
          <span className="num">{Math.round(hp)}%</span>
        </div>
        <div className="h-5 overflow-hidden rounded-full bg-white/20">
          <motion.div className="h-full rounded-full bg-[#EA580C]" animate={{ width: `${hp}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </div>
      </div>
      <ul className="flex w-full max-w-sm flex-col gap-2">
        {ATTACKS.map(([k, label, share], i) => (
          <motion.li key={k} className="rounded-2xl bg-white/10 px-3 py-2" initial={{ opacity: 0, x: -12 }} animate={{ opacity: i < step ? 1 : 0.25, x: 0 }}>
            <div className="flex justify-between font-black">
              <span>{label}</span>
              <span className="num">−{Math.round((b.damage[k] ?? 0) * 20)}</span>
            </div>
            {k !== "budget" && <div className="text-xs text-white/70">{people.map((w) => `${w.name} ${share(w)}`).join(" · ")}</div>}
          </motion.li>
        ))}
      </ul>
      {done && (
        <motion.div className="flex w-full max-w-sm flex-col items-center gap-2 text-center" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className={`num rounded-2xl px-4 py-1 text-2xl ${b.result === "win" ? "bg-[#FACC15] text-[#422006]" : "bg-white/20"}`}>
            {b.result === "win" ? "Victory!" : b.result === "lose" ? `${b.pct}% damage` : `${b.pct}% so far`}
          </span>
          {b.result === "win" && (
            <span className="flex items-center gap-1.5 text-sm">
              <Trophy className="h-4 w-4 text-[#FACC15]" aria-hidden /> +200 XP and +40 coins each{b.loot ? ` · new item: ${b.loot}` : ""}
            </span>
          )}
          {b.result === "lose" && <span className="text-sm">It got away. You still earn {Math.round((b.pct / 100) * 150)} XP for the damage.</span>}
          <span className="text-sm text-white/80">Your XP this week: {data.weekXp}</span>
          <div className="mt-2 grid w-full grid-cols-2 gap-2">
            <a href={`/api/export/csv?weekStart=${week}`} className="btn-secondary flex items-center justify-center text-[#1E2033]">
              Export CSV
            </a>
            <Link href="/plan" className="btn-primary flex items-center justify-center bg-[#FACC15] text-[#422006]">
              Plan next week
            </Link>
          </div>
          <button type="button" className="btn-primary w-full" onClick={onClose}>
            See the wrap
          </button>
        </motion.div>
      )}
    </div>
  );
}
