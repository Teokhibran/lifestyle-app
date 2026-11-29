import { notFound } from "next/navigation";
import { CookingMode } from "@/components/cookbook/CookingMode";
import { listRecipes } from "@/lib/recipes/server";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Cooking" };

export default async function CookPage({ params, searchParams }: PageProps<"/cookbook/[id]/cook">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, userId } = await requireSession();
  const [r] = await listRecipes(supabase, userId, { id });
  if (!r) notFound();
  const s = Number(sp.servings);
  const batch = typeof sp.batch === "string" && /^[0-9a-f-]{36}$/.test(sp.batch) ? sp.batch : null;
  return <CookingMode r={r} servings={Number.isFinite(s) && s > 0 ? s : r.servings} batchId={batch} />;
}
