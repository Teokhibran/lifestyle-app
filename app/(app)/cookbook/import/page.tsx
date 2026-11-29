import Link from "next/link";
import { ImportFlow } from "@/components/cookbook/ImportFlow";
import { myRules } from "@/lib/recipes/server";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Add a recipe" };
const VIAS = ["link", "video", "photo", "ideas", "manual"] as const;

export default async function ImportPage({ searchParams }: PageProps<"/cookbook/import">) {
  const { supabase, userId } = await requireSession();
  const sp = await searchParams;
  const [rules, { settings }] = await Promise.all([myRules(supabase, userId), getSettings(supabase)]);
  const via = VIAS.find((v) => v === sp.via) ?? null;
  const url = typeof sp.url === "string" && /^https?:\/\//.test(sp.url) ? sp.url : null;
  return (
    <section className="flex flex-col gap-3 px-4 pt-2 pb-4">
      <Link href="/cookbook" className="-ml-1 flex min-h-11 items-center self-start px-1 text-link">
        ‹ Cookbook
      </Link>
      <h1 className="text-2xl">Add a recipe</h1>
      <ImportFlow via={via} initialUrl={url} rules={rules} currency={settings.currency} />
    </section>
  );
}
