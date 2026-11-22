import { ImportExport } from "@/components/ImportExport";
import { SubScreen } from "@/components/SubScreen";
import { todayIn } from "@/lib/dates";
import { countFoods, getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Data" };

export default async function DataPage() {
  const { supabase, userId } = await requireSession();
  const [{ settings }, foodsCount] = await Promise.all([getSettings(supabase), countFoods(supabase, userId)]);
  return (
    <SubScreen title="Data">
      <ImportExport today={todayIn(settings.timezone)} foodsCount={foodsCount} />
    </SubScreen>
  );
}
