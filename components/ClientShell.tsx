"use client";

import { MotionConfig } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { THEME_COOKIE, type Theme } from "@/lib/settings";

// Motion respects iOS "Reduce Motion". The theme cookie follows settings.theme, so a second phone
// or a cleared cookie picks up the saved Look on the next screen.
export function ClientShell({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    if (document.documentElement.dataset.theme === theme) return;
    document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
    document.documentElement.dataset.theme = theme;
    router.refresh(); // re-renders the status bar colour (themeColor)
  }, [theme, router]);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
