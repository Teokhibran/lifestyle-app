"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/log", label: "Log", icon: "M4 5h16v11H8l-4 4z" },
  { href: "/today", label: "Today", icon: "M4 20V10m6 10V4m6 16v-7m4 7H2" },
  { href: "/train", label: "Train", icon: "M2 12h3m14 0h3M5 8v8m14-8v8M8 6v12m8-12v12M8 12h8" },
  { href: "/plan", label: "Plan", icon: "M5 4h14v16H5zM9 9h6m-6 4h6m-6 4h3" },
  { href: "/settings", label: "Settings", icon: "M4 7h10m4 0h2M4 17h4m4 0h8M16 5v4M10 15v4" },
] as const;

export function BottomTabs() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 z-10 border-t border-line bg-background/95 backdrop-blur pb-safe"
      style={{ bottom: "calc(0px - var(--bottom-gap, 0px))" }}
    >
      <ul className="mx-auto flex max-w-[640px]">
        {TABS.map((t) => {
          const active = path === t.href || path.startsWith(t.href + "/");
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={t.icon} />
                </svg>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
