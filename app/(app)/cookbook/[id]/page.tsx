import Link from "next/link";
import { notFound } from "next/navigation";
import { RecipeView } from "@/components/cookbook/RecipeView";
import { flagsFor } from "@/lib/recipes/rules";
import { listRecipes, myRules } from "@/lib/recipes/server";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Recipe" };

export default async function RecipePage({ params }: PageProps<"/cookbook/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, userId } = await requireSession();
  const [[r], rules] = await Promise.all([listRecipes(supabase, userId, { id }), myRules(supabase, userId)]);
  if (!r) notFound();
  return (
    <section className="flex flex-col gap-3 px-4 pt-2">
      <Link href="/cookbook" className="-ml-1 flex min-h-11 items-center self-start px-1 text-link">
        ‹ Cookbook
      </Link>
      <RecipeView r={r} flags={flagsFor(r.ingredients, rules)} />
    </section>
  );
}
