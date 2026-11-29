import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { cookies } from "next/headers";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { THEME_COOKIE, type Theme } from "@/lib/settings";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-grotesk", display: "swap" });

const DARK_BG = "#0B0D1A";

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
  return (await cookies()).get(THEME_COOKIE)?.value === "system" ? "system" : "dark";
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
            { media: "(prefers-color-scheme: light)", color: "#ffffff" },
            { media: "(prefers-color-scheme: dark)", color: DARK_BG },
          ]
        : DARK_BG,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme={await theme()} className={`h-full antialiased ${inter.variable} ${grotesk.variable}`}>
      <body className="flex min-h-full flex-col">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
