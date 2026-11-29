import { BookOpen, Camera, Link2, Sparkles } from "lucide-react";
import { Screen } from "@/components/Screen";

export const metadata = { title: "Cookbook" };

// Placeholder until Phase 10 (household cookbook, imports, cooking mode).
export default function CookbookPage() {
  return (
    <Screen title="Cookbook">
      <div className="card flex flex-col items-center gap-3 p-6 text-center">
        <BookOpen className="h-10 w-10 text-protein-ink" aria-hidden />
        <p className="num text-lg font-semibold">Your shared cookbook is coming</p>
        <p className="text-sm text-muted">
          Save recipes from links, YouTube, TikTok, Instagram, photos or ideas, with your swaps and a cooking mode. Until then,
          this week&apos;s recipes are on the Plan tab.
        </p>
        <div className="flex gap-4 pt-1 text-muted">
          <Link2 className="h-5 w-5" aria-hidden />
          <Camera className="h-5 w-5" aria-hidden />
          <Sparkles className="h-5 w-5" aria-hidden />
        </div>
      </div>
    </Screen>
  );
}
