import { CookbookGrid } from "@/components/cookbook/CookbookGrid";
import { listRecipes } from "@/lib/recipes/server";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Cookbook" };

// Household cookbook (docs/06, docs/11).
export default async function CookbookPage() {
  const { supabase, userId } = await requireSession();
  const recipes = await listRecipes(supabase, userId);
  return (
    <section className="flex flex-col gap-3.5 px-4 pt-4 pb-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-[26px]">Cookbook</h1>
        <span className="text-[13px] text-muted">{recipes.length} recipes · ours</span>
      </div>
      <CookbookGrid recipes={recipes} />
    </section>
  );
}
