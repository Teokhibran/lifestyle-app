import { DateNav } from "@/components/DateNav";
import { LogChat, type ChatMessage } from "@/components/LogChat";
import { Screen } from "@/components/Screen";
import { isIsoDate, todayIn } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Log" };

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const param = (await searchParams).date;
  const date = typeof param === "string" && isIsoDate(param) ? param : today;

  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, entry_ids, created_at")
    .eq("user_id", userId)
    .eq("date", date)
    .order("created_at");
  if (error) throw new Error(error.message);

  return (
    <Screen title="Log">
      <DateNav date={date} today={today} basePath="/log" />
      <LogChat key={date} date={date} initial={(data ?? []) as ChatMessage[]} />
    </Screen>
  );
}
