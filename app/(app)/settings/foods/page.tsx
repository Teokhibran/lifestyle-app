import { FoodsManager, type Food } from "@/components/FoodsManager";
import { SubScreen } from "@/components/SubScreen";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Saved foods" };

export default async function FoodsPage() {
  const { supabase, userId } = await requireSession();
  const [{ settings }, { data, error }] = await Promise.all([
    getSettings(supabase),
    supabase.from("foods").select("*").eq("user_id", userId).order("times_used", { ascending: false }).order("name"),
  ]);
  if (error) throw new Error(error.message);
  return (
    <SubScreen title="Saved foods">
      <FoodsManager foods={(data ?? []) as Food[]} currency={settings.currency} />
    </SubScreen>
  );
}
