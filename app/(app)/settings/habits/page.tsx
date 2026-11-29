import { HabitsForm } from "@/components/game/HabitsForm";
import { SubScreen } from "@/components/SubScreen";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Habits" };

export default async function HabitsPage() {
  const { supabase } = await requireSession();
  const { data } = await supabase.from("habits").select("*").order("created_at");
  return (
    <SubScreen title="Habits">
      <HabitsForm habits={data ?? []} />
    </SubScreen>
  );
}
