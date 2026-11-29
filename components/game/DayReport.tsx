"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { fmt } from "@/lib/format";

// Yesterday in one card (docs/10), shown on the first open of the next day until dismissed.
export function DayReport({ report }: { report: { date: string; xp: number; quests_done: number; line: string | null; rings: Record<string, unknown> } }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const r = report.rings as { kcal?: number | null; protein?: number | null; kcal_target?: number | null; protein_target?: number | null; trained?: boolean; planned?: string };
  const dismiss = () => {
    setOpen(false);
    fetch("/api/game/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ report: report.date }) }).catch(() => {});
  };
  return (
    <div className="card card-busy flex flex-col gap-2 p-4" role="status">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[13px] text-muted">Day report · yesterday</div>
          <div className="num text-xl text-link">+{fmt(report.xp)} XP</div>
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss day report" className="-m-2 flex min-h-11 min-w-11 items-center justify-center text-muted">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="text-kcal-ink">
          {fmt(r.kcal ?? 0)} / {fmt(r.kcal_target)} kcal
        </span>
        <span className="text-protein-ink">
          {fmt(r.protein ?? 0)} / {fmt(r.protein_target)} g
        </span>
        <span>{report.quests_done} / 3 quests</span>
        {r.planned && r.planned !== "rest" && <span className="text-train-ink">{r.trained ? "Trained" : "No session"}</span>}
      </div>
      {report.line && <p className="text-sm">{report.line}</p>}
    </div>
  );
}
