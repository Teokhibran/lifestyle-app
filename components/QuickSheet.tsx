"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Camera, Dumbbell, ImageUp, MessageCircle, Receipt, Scale, Utensils, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { setPendingPhoto } from "@/lib/pending-photo";

type Item = { label: string; sub: string; Icon: typeof Utensils; color: string } & (
  | { href: string }
  | { photo: "camera" | "receipt" | "workout" }
);

// The + sheet: the fast ways in. Everything still lands on the existing screens (Log, Today, Train).
export function QuickSheet({ open, onClose, today }: { open: boolean; onClose: () => void; today: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const kind = useRef<"camera" | "receipt" | "workout">("camera");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const items: Item[] = [
    { label: "Log food", sub: "Type what you ate", Icon: Utensils, color: "text-kcal-ink", href: "/log" },
    { label: "Photo", sub: "Meal or label", Icon: Camera, color: "text-kcal-ink", photo: "camera" },
    { label: "Weigh-in", sub: "kg, no Claude", Icon: Scale, color: "text-water-ink", href: "/today?add=weight" },
    { label: "Workout screenshot", sub: "One or more, any app", Icon: ImageUp, color: "text-train-ink", photo: "workout" },
    { label: "Set logger", sub: "Log sets as you go", Icon: Dumbbell, color: "text-train-ink", href: `/train/${today}` },
    { label: "Receipt", sub: "Groceries or eating out", Icon: Receipt, color: "text-gold-ink", photo: "receipt" },
    { label: "Import recipe", sub: "Link, video or photo", Icon: BookOpen, color: "text-protein-ink", href: "/cookbook/import" },
    { label: "Ask", sub: "Question for Claude", Icon: MessageCircle, color: "text-link", href: "/log" },
  ];

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])].slice(0, 6);
          e.target.value = "";
          if (!files.length) return;
          setPendingPhoto({ files, note: kind.current === "receipt" ? "Receipt" : kind.current === "workout" ? "Workout screenshot" : "" });
          onClose();
          router.push("/log");
        }}
      />
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="scrim"
              className="fixed inset-0 z-30 bg-black/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
            />
            <motion.div
              key="sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Quick add"
              className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[640px] rounded-t-[24px] border-t-2 border-line bg-background px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <div className="flex items-center justify-between pb-2">
                <h2 className="text-lg font-semibold">Add</h2>
                <button type="button" onClick={onClose} aria-label="Close" className="flex min-h-11 min-w-11 items-center justify-center text-muted">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
              <ul className="grid grid-cols-2 gap-2">
                {items.map((it) => {
                  const inner = (
                    <>
                      <it.Icon className={`h-6 w-6 shrink-0 ${it.color}`} aria-hidden />
                      <span className="flex min-w-0 flex-col text-left">
                        <span className="font-black">{it.label}</span>
                        <span className="truncate text-xs text-muted">{it.sub}</span>
                      </span>
                    </>
                  );
                  const cls = "card press flex min-h-16 w-full items-center gap-3 px-3 py-2";
                  return (
                    <li key={it.label}>
                      {"href" in it ? (
                        <Link href={it.href} className={cls} onClick={onClose}>
                          {inner}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className={cls}
                          onClick={() => {
                            kind.current = it.photo;
                            if (it.photo === "camera") {
                              fileRef.current?.setAttribute("capture", "environment");
                              fileRef.current?.removeAttribute("multiple");
                            } else {
                              fileRef.current?.removeAttribute("capture");
                              fileRef.current?.setAttribute("multiple", "");
                            }
                            fileRef.current?.click();
                          }}
                        >
                          {inner}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
