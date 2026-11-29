import { BottomTabs } from "@/components/BottomTabs";
import { ClientShell } from "@/components/ClientShell";
import { InstallHint } from "@/components/InstallHint";
import { todayIn } from "@/lib/dates";
import { asTheme } from "@/lib/settings";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireSession();
  const { settings } = await getSettings(supabase);
  return (
    <ClientShell theme={asTheme(settings.theme)}>
      <main className="mx-auto w-full max-w-[640px] flex-1 pt-safe pb-tabs">
        <InstallHint />
        {children}
      </main>
      <BottomTabs today={todayIn(settings.timezone)} />
    </ClientShell>
  );
}
