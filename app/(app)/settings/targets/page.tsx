import { SettingsForm, type Field } from "@/components/SettingsForm";
import { SubScreen } from "@/components/SubScreen";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Targets and budget" };

export default async function TargetsPage() {
  const { supabase } = await requireSession();
  const { settings, household } = await getSettings(supabase);
  const fields: Field[] = [
    { kind: "number", name: "kcal", label: "Calories per day", unit: "kcal" },
    { kind: "number", name: "protein_g", label: "Protein per day", unit: "g" },
    { kind: "number", name: "carbs_g", label: "Carbs per day", unit: "g" },
    { kind: "number", name: "fat_g", label: "Fat per day", unit: "g" },
    { kind: "number", name: "fiber_g", label: "Fiber per day", unit: "g" },
    { kind: "number", name: "sodium_mg_max", label: "Sodium, max per day", unit: "mg" },
    { kind: "number", name: "sat_fat_g_max", label: "Saturated fat, max per day", unit: "g" },
    {
      kind: "number",
      name: "weekly_budget",
      label: "Weekly food budget (shared)",
      unit: settings.currency,
      hint: "Shared with your household: groceries plus food each of you buys out.",
    },
    {
      kind: "number",
      name: "pantry_start",
      label: "Food at home when you started (shared)",
      unit: settings.currency,
      hint: "Rough value of the food already at home before your first grocery receipt. Stock left starts from it.",
    },
  ];
  return (
    <SubScreen title="Targets and budget">
      <SettingsForm fields={fields} values={{ ...settings, weekly_budget: household.weekly_budget, pantry_start: household.pantry_start }} />
    </SubScreen>
  );
}
