import Link from "next/link";
import { DateNav } from "@/components/DateNav";
import { PantryCard } from "@/components/PantryCard";
import { Screen } from "@/components/Screen";
import { TodayEntries } from "@/components/TodayEntries";
import { TotalsBars } from "@/components/TotalsBars";
import { isIsoDate, todayIn } from "@/lib/dates";
import { kgToLb } from "@/lib/entries";
import { fmt } from "@/lib/format";
import { getDay, getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: PageProps<"/today">) {
  const { supabase, userId } = await requireSession();
  const { settings, household } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const param = (await searchParams).date;
  const date = typeof param === "string" && isIsoDate(param) ? param : today;
  const day = await getDay(supabase, userId, date);

  return (
    <Screen title="Today">
      <DateNav date={date} today={today} basePath="/today" />
      <TotalsBars totals={day.totals} settings={day.settings} spend={day.spend} budget={day.budget} />

      <Link href="/progress" className="flex items-center justify-between rounded-xl border border-line px-4 py-3 text-sm">
        <span className="text-muted">Weight</span>
        <span>
          {day.weight.kg != null ? (
            <>
              <strong>{fmt(day.weight.kg, 1)} kg</strong> / {fmt(kgToLb(day.weight.kg), 0)} lb
            </>
          ) : (
            "not logged"
          )}
          {day.weight.weekAvg != null && (
            <span className="text-muted">
              {" "}
              · week avg {fmt(day.weight.weekAvg, 1)} kg ({day.weight.weekCount})
            </span>
          )}
          <span className="text-accent"> ›</span>
        </span>
      </Link>

      <PantryCard pantry={day.pantry} currency={day.settings.currency} startSet={household.pantry_start != null} />

      <TodayEntries entries={day.entries} date={date} userId={userId} currency={day.settings.currency} />
    </Screen>
  );
}
