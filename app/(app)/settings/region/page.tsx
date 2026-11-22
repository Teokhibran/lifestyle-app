import { SettingsForm, type Field } from "@/components/SettingsForm";
import { SubScreen } from "@/components/SubScreen";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Time zone and currency" };

export default async function RegionPage() {
  const { supabase } = await requireSession();
  const { settings } = await getSettings(supabase);
  const fields: Field[] = [
    {
      kind: "text",
      name: "timezone",
      label: "Time zone",
      list: Intl.supportedValuesOf("timeZone"),
      hint: "Decides what “today” is. Chicago: America/Chicago · Barcelona: Europe/Madrid",
    },
    { kind: "text", name: "currency", label: "Base currency", upper: true, hint: "Totals and budget are shown in this currency." },
    {
      kind: "rates",
      name: "rates",
      label: "Exchange rates",
      hint: "One per line: value of 1 unit in your base currency, e.g. “EUR 1.08”.",
    },
  ];
  return (
    <SubScreen title="Time zone and currency">
      <SettingsForm fields={fields} values={settings} />
    </SubScreen>
  );
}
