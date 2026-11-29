import Link from "next/link";
import { Avatar, type AvatarLook } from "./Avatar";
import { fmt } from "@/lib/format";

// Purple hero card (look B): avatar, name, title, LV pill, yellow XP bar. Taps through to Profile.
export function HeroCard({
  name,
  level = 1,
  title = "Rookie",
  into = 0,
  span = 707,
  avatar,
  href = "/profile",
}: {
  name: string;
  level?: number;
  title?: string;
  into?: number;
  span?: number;
  avatar?: AvatarLook;
  href?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={`${name}, level ${level}. Open profile`}
      className="card press flex items-center gap-3.5 p-4 text-white"
      style={{ background: "var(--hero-bg)", borderColor: "var(--hero-edge)" }}
    >
      <Avatar look={avatar} tile="#EDE9FE" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[22px] font-black">{name}</span>
          <span className="num shrink-0 rounded-[10px] bg-[#FACC15] px-2 py-0.5 text-[13px] text-[#422006]">LV {level}</span>
        </div>
        <span className="text-sm text-[#EDE9FE]">{title}</span>
        <div className="h-3.5 overflow-hidden rounded-full bg-[#4C1D95]">
          <div className="h-full rounded-full bg-[#FACC15]" style={{ width: `${Math.min(100, (into / Math.max(1, span)) * 100)}%` }} />
        </div>
        <span className="num text-xs font-bold text-[#EDE9FE]">
          {fmt(into)} / {fmt(span)} XP to level {level + 1}
        </span>
      </div>
    </Link>
  );
}
