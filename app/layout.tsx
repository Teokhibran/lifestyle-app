import type { Metadata, Viewport } from "next";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { ScreenFit } from "@/components/ScreenFit";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Lifestyle", template: "%s · Lifestyle" },
  description: "Food, training, groceries and budget.",
  applicationName: "Lifestyle",
  appleWebApp: { capable: true, title: "Lifestyle", statusBarStyle: "black-translucent" },
  other: { "apple-mobile-web-app-capable": "yes" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {children}
        <RegisterServiceWorker />
        <ScreenFit />
      </body>
    </html>
  );
}
