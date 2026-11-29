import { GameSettingsForm } from "@/components/game/GameSettingsForm";
import { SubScreen } from "@/components/SubScreen";
import { xpTable } from "@/lib/game/xp";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Game" };

export default async function GameSettingsPage() {
  const { supabase, userId } = await requireSession();
  const [{ settings }, cfg] = await Promise.all([getSettings(supabase), supabase.from("game_config").select("xp_table").eq("user_id", userId).maybeSingle()]);
  return (
    <SubScreen title="Game">
      <GameSettingsForm showToPartner={settings.show_game_to_partner !== false} sounds={!!settings.game_sounds} table={xpTable(cfg.data?.xp_table as Record<string, number> | null)} />
    </SubScreen>
  );
}
