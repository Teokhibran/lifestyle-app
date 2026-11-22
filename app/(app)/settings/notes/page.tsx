import { SectionEditor } from "@/components/SectionEditor";
import { SubScreen } from "@/components/SubScreen";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Notes" };

export default async function NotesPage() {
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase
    .from("blueprint_sections")
    .select("key, title, body_md")
    .eq("user_id", userId)
    .order("position");
  if (error) throw new Error(error.message);
  return (
    <SubScreen title="Notes">
      <p className="-mt-2 text-sm text-muted">
        Your rules, cooking notes, stores and prices. Claude reads these (about 1,500 words) with every message; Blueprint can
        propose edits.
      </p>
      {data?.length ? <SectionEditor sections={data} /> : <p className="text-muted">No notes yet.</p>}
    </SubScreen>
  );
}
