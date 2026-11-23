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
      <RemindersForm
        initial={{
          ...DEFAULT_REMINDERS,
          ...(settings.reminders ?? {}),
          weigh_in: { ...DEFAULT_REMINDERS.weigh_in, ...(settings.reminders?.weigh_in ?? {}) },
          food_log: { ...DEFAULT_REMINDERS.food_log, ...(settings.reminders?.food_log ?? {}) },
        }}
        cookDays={settings.cook_days ?? []}
      />
    </SubScreen>
  );
}
