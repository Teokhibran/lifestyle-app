import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { cookies } from "next/headers";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { THEME_COOKIE, asTheme, type Theme } from "@/lib/settings";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin"], weight: ["600", "700", "800", "900"], variable: "--font-nunito", display: "swap" });

const DARK_BG = "#0B0D1A";
const BRIGHT_BG = "#F4F5FA";

export const metadata: Metadata = {
  title: { default: "Lifestyle", template: "%s · Lifestyle" },
  description: "Food, training, groceries and budget.",
  applicationName: "Lifestyle",
  // Status bar `default`, not translucent: the app starts below the status bar (DECISIONS, Nov 22).
  appleWebApp: { capable: true, title: "Lifestyle", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
};

async function theme(): Promise<Theme> {
  return asTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  const t = await theme();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    // The status bar strip takes this colour; it matches the app background.
    themeColor:
      t === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: BRIGHT_BG },
            { media: "(prefers-color-scheme: dark)", color: DARK_BG },
          ]
        : t === "dark"
          ? DARK_BG
          : BRIGHT_BG,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme={await theme()} className={`h-full antialiased ${nunito.variable}`}>
      <body className="flex min-h-full flex-col">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
