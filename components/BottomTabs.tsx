"use client";

import { BookOpen, CalendarDays, Dumbbell, House, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QuickSheet } from "./QuickSheet";
import { setPendingPhoto } from "@/lib/pending-photo";

const LEFT = [
  { href: "/home", label: "Home", Icon: House, also: ["/today"] },
  { href: "/plan", label: "Plan", Icon: CalendarDays, also: [] },
];
const RIGHT = [
  { href: "/cookbook", label: "Cookbook", Icon: BookOpen, also: [] },
  { href: "/train", label: "Train", Icon: Dumbbell, also: ["/progress"] },
];

// Home · Plan · (+) · Cookbook · Train (docs/06). Log is behind +, Settings behind the gear on Home.
export function BottomTabs({ today }: { today: string }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const camRef = useRef<HTMLInputElement>(null);
  const pressed = useRef<number | null>(null);
  const longPress = useRef(false);

  const tab = (t: (typeof LEFT)[number]) => {
    const active = [t.href, ...t.also].some((h) => path === h || path.startsWith(h + "/"));
    return (
      <li key={t.href} className="flex-1">
        <Link
          href={t.href}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold ${active ? "text-link" : "text-muted"}`}
        >
          <t.Icon className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden />
          {t.label}
        </Link>
      </li>
    );
  };

  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-line bg-card pb-safe">
        <ul className="mx-auto flex h-16 max-w-[640px] items-start pt-1">
          {LEFT.map(tab)}
          <li className="flex flex-1 justify-center">
            <button
              type="button"
              aria-label="Quick add (hold for camera)"
              aria-expanded={open}
              className="-mt-5 flex h-[60px] w-[60px] items-center justify-center rounded-[20px] border-b-[5px] border-accent-edge bg-accent text-white transition-transform active:translate-y-0.5 active:border-b-[3px]"
              onPointerDown={() => {
                longPress.current = false;
                pressed.current = window.setTimeout(() => (longPress.current = true), 500);
              }}
              onPointerUp={() => {
                if (pressed.current) window.clearTimeout(pressed.current);
                // Held: open the camera straight away (pointerup counts as a tap for iOS, so the picker opens).
                if (longPress.current) camRef.current?.click();
              }}
              onPointerLeave={() => pressed.current && window.clearTimeout(pressed.current)}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (longPress.current) return;
                setOpen(true);
              }}
            >
              <Plus className="h-7 w-7" strokeWidth={2.5} aria-hidden />
            </button>
          </li>
          {RIGHT.map(tab)}
        </ul>
      </nav>
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setPendingPhoto({ files: [file], note: "" });
          router.push("/log");
        }}
      />
      <QuickSheet open={open} onClose={() => setOpen(false)} today={today} />
    </>
  );
}
