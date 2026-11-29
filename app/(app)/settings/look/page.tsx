import { LookForm } from "@/components/LookForm";
import { SubScreen } from "@/components/SubScreen";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Look" };

export default async function LookPage() {
  const { supabase } = await requireSession();
  const { settings } = await getSettings(supabase);
  return (
    <SubScreen title="Look">
      <LookForm theme={settings.theme === "system" ? "system" : "dark"} name={settings.display_name ?? ""} />
    </SubScreen>
  );
}
