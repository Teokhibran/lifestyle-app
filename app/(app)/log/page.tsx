import { DateNav } from "@/components/DateNav";
import { LogChat, type ChatMessage, type PlanMode } from "@/components/LogChat";
import { Screen } from "@/components/Screen";
import { isIsoDate, todayIn, weekLabel, weekStart } from "@/lib/dates";
import { planningWeek } from "@/lib/server/planning";
import { getSettings } from "@/lib/server/data";
import { signedUrls } from "@/lib/server/photos";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Log" };

const TITLES = { start_week: "Start week", wrap: "Wrap", blueprint: "Blueprint" } as const;

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const sp = await searchParams;
  const param = sp.date;
  const date = typeof param === "string" && isIsoDate(param) ? param : today;
  // Planning modes come from the Plan tab: /log?mode=start_week&week=YYYY-MM-DD
  const mode = (["start_week", "wrap", "blueprint"] as const).find((m) => m === sp.mode) ?? null;
  const week =
    typeof sp.week === "string" && isIsoDate(sp.week)
      ? weekStart(sp.week)
      : mode === "start_week"
        ? planningWeek(today)
        : weekStart(today);

  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, entry_ids, created_at, image_path, image_paths, mode")
    .eq("user_id", userId)
    .eq("date", date)
    .order("created_at");
  if (error) throw new Error(error.message);
  // Planning gets its own screen: only that mode's messages (a Start week chat started today), not the food log.
  const rows = ((data ?? []) as Array<ChatMessage & { mode: string }>).filter((m) =>
    mode ? m.mode === mode || (mode === "start_week" && m.mode === "stock_check") : m.mode === "log" || !m.mode,
  );
  const urls = await signedUrls(
    supabase,
    rows.flatMap((m) => (m.image_paths?.length ? m.image_paths : m.image_path ? [m.image_path] : [])),
  );
  const initial = rows.map((m) =>
    m.image_path ? { ...m, image_url: urls[m.image_path], image_urls: (m.image_paths?.length ? m.image_paths : [m.image_path]).map((p) => urls[p] ?? null) } : m,
  );

  return (
    <Screen title={mode ? TITLES[mode] : "Log"}>
      {mode ? null : <DateNav date={date} today={today} basePath="/log" />}
      <LogChat
        key={`${date}-${mode ?? "log"}-${week}`}
        date={date}
        initial={initial}
        mode={mode as PlanMode | null}
        week={mode ? week : null}
        weekText={mode ? weekLabel(week) : null}
        prefill={!mode && typeof sp.prefill === "string" ? sp.prefill.slice(0, 300) : null}
      />
    </Screen>
  );
}
