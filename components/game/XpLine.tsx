"use client";

import { motion } from "framer-motion";

export type GameLine = { xp: number; coins: number; paid: Array<{ kind: string; xp: number; note?: string }>; quests: Array<{ title: string; progress: number; done: boolean }>; level: { level: number; levelUp: boolean } | null };

/** "+50 XP · protein quest 70%" under a reply; the number floats up once (docs/06). */
export function gameText(g: GameLine): string | null {
  const parts: string[] = [];
  if (g.xp) parts.push(`+${g.xp} XP`);
  if (g.coins) parts.push(`+${g.coins} coins`);
  for (const p of g.paid.filter((x) => x.note?.startsWith("PR:"))) parts.push(p.note!);
  const badge = g.paid.find((p) => p.note?.startsWith("Badge:"));
  if (badge) parts.push(badge.note!.replace("Badge: ", "badge: "));
  const q = g.quests.find((x) => !x.done && x.progress > 0 && /protein/i.test(x.title)) ?? g.quests.find((x) => !x.done && x.progress > 0);
  if (q) parts.push(`${q.title.toLowerCase().replace(/^hit /, "")} ${Math.round(q.progress * 100)}%`);
  if (g.level?.levelUp) parts.push(`level ${g.level.level}!`);
  return parts.length ? parts.join(" · ") : null;
}

export function XpLine({ game }: { game: GameLine }) {
  const text = gameText(game);
  if (!text) return null;
  return (
    <motion.span
      className="num self-start rounded-full bg-accent-tint px-3 py-1 text-[13px] text-link"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7 }}
    >
      {text}
    </motion.span>
  );
}
