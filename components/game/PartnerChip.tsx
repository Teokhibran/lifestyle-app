import { Flame } from "lucide-react";
import { Avatar, type AvatarLook } from "../home/Avatar";
import type { Player } from "@/lib/game/home";

// The partner: name, level, title and streak counts only (never food or weight; docs/10).
export function PartnerChip({ p }: { p: Player }) {
  return (
    <div className="card flex items-center gap-3 px-3 py-2" aria-label={`${p.display_name}, level ${p.level}`}>
      <Avatar size={40} look={p.avatar as AvatarLook} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-black">
          {p.display_name} <span className="num text-[13px] text-link">LV {p.level}</span>
        </div>
        <div className="text-xs text-muted">{p.title}</div>
      </div>
      <span className="num flex items-center gap-1 text-sm text-kcal-ink">
        <Flame className="h-4 w-4" aria-hidden />
        {p.streaks?.log ?? 0}
      </span>
      {p.boss_damage != null && <span className="num text-sm text-train-ink">{p.boss_damage} hits</span>}
    </div>
  );
}
