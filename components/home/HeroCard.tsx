import Link from "next/link";
import { Avatar } from "./Avatar";
import { levelFromXp, titleFor } from "@/lib/game/levels";
import { fmt } from "@/lib/format";

// Name, title, level, XP and coins. Phase 7: everyone starts at level 1 with 0 XP until the game
// core (Phase 8) writes game_state.
export function HeroCard({ name, xp = 0, coins = 0 }: { name: string; xp?: number; coins?: number }) {
  const { level, into, span } = levelFromXp(xp);
  return (
    <Link href="/settings" aria-label="Your profile and settings" className="card card-active flex items-center gap-4 p-4">
      <div className="relative shrink-0">
        <Avatar />
        <span className="num absolute -right-2 -bottom-2 rounded-[10px] bg-xp px-1.5 py-0.5 text-xs font-bold text-white">Lv {level}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="num truncate text-xl font-bold">{name}</span>
        <span className="text-sm text-xp-2">{titleFor(level)}</span>
        <div className="h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-gradient-to-r from-xp to-xp-2" style={{ width: `${(into / span) * 100}%` }} />
        </div>
        <div className="flex justify-between text-xs text-muted">
          <span className="num">
            {fmt(into)} / {fmt(span)} XP
          </span>
          <span className="num text-gold">{fmt(coins)} coins</span>
        </div>
      </div>
    </Link>
  );
}
