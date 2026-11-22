import { Screen } from "@/components/Screen";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../../(auth)/login/actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined) ?? "";

  return (
    <Screen title="Settings">
      <p className="text-muted">Targets, budget, program and data will live here.</p>
      <div className="rounded-xl border border-line p-4">
        <p className="text-sm text-muted">Signed in as</p>
        <p className="break-all">{email}</p>
      </div>
      <form action={signOut}>
        <button type="submit" className="btn-secondary w-full">
          Sign out
        </button>
      </form>
    </Screen>
  );
}
