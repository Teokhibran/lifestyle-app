import Link from "next/link";
import { DateNav } from "@/components/DateNav";
import { Rings } from "@/components/home/Rings";
import { PantryCard } from "@/components/PantryCard";
import { Screen } from "@/components/Screen";
import { TodayEntries } from "@/components/TodayEntries";
import { TotalsBars } from "@/components/TotalsBars";
import { isIsoDate, todayIn } from "@/lib/dates";
import { kgToLb } from "@/lib/entries";
import { fmt } from "@/lib/format";
import { kcalRange } from "@/lib/game/levels";
import { share } from "@/lib/home";
import { getDay, getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: PageProps<"/today">) {
  const { supabase, userId } = await requireSession();
  const { settings, household } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const sp = await searchParams;
  const param = sp.date;
  const date = typeof param === "string" && isIsoDate(param) ? param : today;
  const day = await getDay(supabase, userId, date);
  const t = day.totals;
  const s = day.settings;
  const range = s.kcal ? kcalRange(s.kcal) : null;
  const kcalOver = range != null && t.kcal != null && t.kcal > range.high;
  const fiberTarget = s.fiber_g;

  return (
    <Screen title="Today">
      <DateNav date={date} today={today} basePath="/today" />
      <div className="card flex items-center justify-center gap-5 p-4">
        <Rings
          size={176}
          label={`${fmt(t.kcal)} of ${fmt(s.kcal)} kcal, ${fmt(t.protein_g)} of ${fmt(s.protein_g)} g protein, ${fmt(t.fiber_g)} of ${fmt(fiberTarget)} g fiber`}
          rings={[
            { label: "kcal", share: share(t.kcal, s.kcal), color: "var(--kcal)", over: kcalOver },
            { label: "protein", share: share(t.protein_g, s.protein_g), color: "var(--protein)" },
            { label: "fiber", share: share(t.fiber_g, fiberTarget), color: "var(--water)" },
          ]}
        />
        <div className="flex flex-col gap-2 text-xs text-muted">
          <div>
            <div className={`num text-lg font-bold ${kcalOver ? "text-danger" : "text-kcal-ink"}`}>{fmt(t.kcal ?? 0)}</div>
            <div>of {fmt(s.kcal)} kcal</div>
          </div>
          <div>
            <div className="num text-lg font-bold text-protein-ink">{fmt(t.protein_g ?? 0)} g</div>
            <div>of {fmt(s.protein_g)} g protein</div>
          </div>
          <div>
            <div className="num text-lg font-bold text-water-ink">{fmt(t.fiber_g ?? 0)} g</div>
            <div>of {fmt(fiberTarget)} g fiber</div>
          </div>
        </div>
      </div>
      <TotalsBars totals={day.totals} settings={day.settings} spend={day.spend} budget={day.budget} />

      <Link href="/progress" className="card flex items-center justify-between px-4 py-3 text-sm">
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
          <span className="text-link"> ›</span>
        </span>
      </Link>

      <PantryCard pantry={day.pantry} currency={day.settings.currency} startSet={household.pantry_start != null} />

      <TodayEntries startWeight={sp.add === "weight"} entries={day.entries} date={date} userId={userId} currency={day.settings.currency} />
    </Screen>
  );
}
