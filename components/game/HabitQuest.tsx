"use client";

import { Check, Repeat } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

// A custom habit as a quest card: tap to mark done, or enter a number (e.g. minutes).
export function HabitQuest({ id, title, xp, done, checkType, target }: { id: string; title: string; xp: number; done: boolean; checkType?: string; target?: number | null }) {
  const router = useRouter();
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const log = async (body: Record<string, unknown>) => {
    setBusy(true);
    await fetch(`/api/habits/${id}/log`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    router.refresh();
  };
  return (
    <div className={`card flex items-center gap-3 p-3.5 ${done ? "card-done" : ""}`}>
      <div className="tile" style={{ background: done ? "var(--protein)" : "var(--accent-tint)" }}>
        {done ? <Check className="h-6 w-6 text-white" strokeWidth={3} aria-hidden /> : <Repeat className="h-5 w-5 text-link" strokeWidth={2.5} aria-hidden />}
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <span className={done ? "text-muted" : ""}>
          {title}
          {checkType === "number" && target ? <span className="text-[13px] text-muted"> · {target}</span> : null}
        </span>
        {done ? (
          <button type="button" disabled={busy} onClick={() => log({ undo: true })} className="text-xs text-muted" aria-label={`Undo ${title}`}>
            +{xp} · undo
          </button>
        ) : checkType === "number" ? (
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (val) void log({ value: Number(val) });
            }}
          >
            <input value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" aria-label={`${title} amount`} className="field h-10 min-h-10 w-16 px-2 text-center" />
            <button type="submit" disabled={busy} className="btn-primary min-h-10 px-3 text-xs">
              +{xp}
            </button>
          </form>
        ) : (
          <button type="button" disabled={busy} onClick={() => log({})} className="btn-primary min-h-10 px-3 text-xs">
            Done +{xp}
          </button>
        )}
      </div>
    </div>
  );
}
