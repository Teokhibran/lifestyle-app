import { ChefHat } from "lucide-react";
import Link from "next/link";
import type { RecipeRow } from "@/lib/recipes/server";
import { money } from "@/lib/format";

export const SOURCE_LABEL: Record<string, string> = { link: "Link", youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", video: "Video", photo: "Photo", claude: "Claude", manual: "Ours", log: "Ours", seed: "Ours" };
const TINTS = ["var(--kcal-tint)", "var(--protein-tint)", "var(--water-tint)", "var(--gold-tint)", "var(--accent-tint)", "var(--train-tint)"];

export const n = (v: unknown) => (typeof v === "number" ? v : null);
export const stars = (r: number | null | undefined) => (r ? "★".repeat(r) + "☆".repeat(5 - r) : "");

// Cookbook grid card: photo (or a tinted tile), title, per serving kcal · protein · cost, your stars.
export function RecipeCard({ r, i }: { r: RecipeRow; i: number }) {
  const ps = r.per_serving ?? {};
  return (
    <Link href={`/cookbook/${r.id}`} className="card press flex flex-col overflow-hidden">
      <div className="relative flex h-24 items-center justify-center" style={{ background: TINTS[i % TINTS.length] }}>
        {r.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- external thumbnails and signed links
          <img src={r.image} alt="" className="h-full w-full object-cover" />
        ) : (
          <ChefHat className="h-9 w-9 text-muted" aria-hidden />
        )}
        <span className="absolute top-2 left-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-[#1E2033]">{SOURCE_LABEL[r.source_type] ?? "Ours"}</span>
      </div>
      <div className="flex flex-col gap-0.5 p-2.5">
        <span className="line-clamp-2 font-black leading-tight">{r.title}</span>
        <span className="text-[13px] text-muted">
          {r.numbers_pending ? "numbers pending" : `${n(ps.kcal) == null ? "–" : Math.round(n(ps.kcal)!)} kcal · ${n(ps.protein_g) == null ? "–" : Math.round(n(ps.protein_g)!)} g${n(ps.cost) != null ? ` · ${money(n(ps.cost), typeof ps.currency === "string" ? ps.currency : "USD")}` : ""}`}
        </span>
        {(r.rating || r.times_cooked > 0) && (
          <span className="text-[13px] text-gold-ink">
            {stars(r.rating)}
            {r.times_cooked > 0 ? `${r.rating ? " · " : ""}cooked ${r.times_cooked}×` : ""}
          </span>
        )}
      </div>
    </Link>
  );
}
