import { SettingsForm, type Field } from "@/components/SettingsForm";
import { SubScreen } from "@/components/SubScreen";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Schedule" };

const FIELDS: Field[] = [
  { kind: "schedule", name: "schedule", label: "Training by day" },
  { kind: "number", name: "sessions_per_week", label: "Sessions per week", integer: true },
  { kind: "days", name: "cook_days", label: "Cook days", hint: "Batch cooking days for the weekly plan." },
];

export default async function SchedulePage() {
  const { supabase } = await requireSession();
  const { settings } = await getSettings(supabase);
  return (
    <SubScreen title="Schedule">
      <SettingsForm fields={FIELDS} values={settings} />
    </SubScreen>
  );
}
