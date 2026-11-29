import Link from "next/link";
import { GroceryList } from "@/components/plan/GroceryList";
import { isIsoDate, todayIn, weekLabel, weekStart } from "@/lib/dates";
import { rebuildGroceries } from "@/lib/plan/server";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Grocery list" };

export default async function GroceriesPage({ searchParams }: PageProps<"/plan/groceries">) {
  const { supabase, userId } = await requireSession();
  const { settings, household } = await getSettings(supabase);
  const sp = await searchParams;
  const week = weekStart(typeof sp.week === "string" && isIsoDate(sp.week) ? sp.week : todayIn(settings.timezone));
  const list = await rebuildGroceries(supabase, userId, week);
  return (
    <section className="flex flex-col gap-3 px-4 pt-2 pb-4">
      <Link href={`/plan?week=${week}`} className="-ml-1 flex min-h-11 items-center self-start px-1 text-link">
        ‹ Plan
      </Link>
      <h1 className="text-2xl">Household groceries</h1>
      <p className="-mt-2 text-sm text-muted">{weekLabel(week)}</p>
      <GroceryList week={week} items={list.items} total={list.total} budget={household.weekly_budget} currency={settings.currency} />
    </section>
  );
}
