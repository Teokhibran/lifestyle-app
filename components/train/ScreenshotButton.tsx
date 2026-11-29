"use client";

import { ImageUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { setPendingPhoto } from "@/lib/pending-photo";

export const WORKOUT_NOTE = "Workout screenshot";

// Pick a workout screenshot (Hevy etc.) and open the Log with it attached: tap Send and Claude logs the session.
export function ScreenshotButton({ date, today, className = "btn-secondary" }: { date: string; today: string; className?: string }) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={`${className} flex items-center justify-center gap-2`} onClick={() => ref.current?.click()}>
        <ImageUp className="h-5 w-5" aria-hidden /> Send a screenshot
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setPendingPhoto({ file, note: WORKOUT_NOTE });
          router.push(date === today ? "/log" : `/log?date=${date}`);
        }}
      />
    </>
  );
}
