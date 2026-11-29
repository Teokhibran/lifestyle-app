"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { XpLine, type GameLine } from "../game/XpLine";

// "Ate it" on Home's Next up: logs the planned meal (no Claude) and pays XP.
export function AteItButton({ slotId }: { slotId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [game, setGame] = useState<GameLine | null>(null);
  if (game) return <XpLine game={game} />;
  return (
    <button
      type="button"
      disabled={busy}
      className="btn-primary shrink-0 bg-protein text-[#052E16]"
      onClick={async () => {
        setBusy(true);
        const r = await fetch(`/api/board/slots/${slotId}/eaten`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
        const j = await r?.json().catch(() => null);
        setBusy(false);
        if (r?.ok) {
          setGame(j.game ?? { xp: 0, coins: 0, paid: [], quests: [], level: null });
          window.setTimeout(() => router.refresh(), 1200);
        }
      }}
    >
      {busy ? "…" : "Ate it"}
    </button>
  );
}
