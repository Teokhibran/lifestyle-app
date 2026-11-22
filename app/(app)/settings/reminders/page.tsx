import { RemindersForm } from "@/components/RemindersForm";
import { SubScreen } from "@/components/SubScreen";
import { DEFAULT_REMINDERS } from "@/lib/reminders";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Reminders" };

export default async function RemindersPage() {
  const { supabase } = await requireSession();
  const { settings } = await getSettings(supabase);
  return (
    <SubScreen title="Reminders">
      <RemindersForm initial={{ ...DEFAULT_REMINDERS, ...(settings.reminders ?? {}) }} cookDays={settings.cook_days ?? []} />
    </SubScreen>
  );
}
