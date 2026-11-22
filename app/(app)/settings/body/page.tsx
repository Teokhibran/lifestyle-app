import { SettingsForm, type Field } from "@/components/SettingsForm";
import { SubScreen } from "@/components/SubScreen";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Goal and body" };

const FIELDS: Field[] = [
  { kind: "number", name: "goal_weight_kg", label: "Goal weight", unit: "kg" },
  { kind: "number", name: "start_weight_kg", label: "Start weight", unit: "kg" },
  { kind: "number", name: "height_cm", label: "Height", unit: "cm", integer: true },
  { kind: "number", name: "birth_year", label: "Birth year", integer: true },
  { kind: "number", name: "water_bottle_ml", label: "Water bottle size", unit: "ml", integer: true },
  { kind: "number", name: "bottles_rest", label: "Bottles on rest days", integer: true },
  { kind: "number", name: "bottles_gym", label: "Bottles on gym days", integer: true },
];

export default async function BodyPage() {
  const { supabase } = await requireSession();
  const { settings } = await getSettings(supabase);
  return (
    <SubScreen title="Goal and body">
      <SettingsForm fields={FIELDS} values={settings} />
    </SubScreen>
  );
}
