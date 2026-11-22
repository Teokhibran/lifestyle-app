import { ProgramEditor } from "@/components/ProgramEditor";
import { SubScreen } from "@/components/SubScreen";
import { requireSession } from "@/lib/server/session";
import { loadProgram } from "@/lib/server/training";

export const metadata = { title: "Program" };

export default async function ProgramPage() {
  const { supabase, userId } = await requireSession();
  const exercises = await loadProgram(supabase, userId);
  return (
    <SubScreen title="Program">
      <p className="-mt-2 text-sm text-muted">Sessions and their exercises. Claude and the Train screen use this.</p>
      <ProgramEditor exercises={exercises} />
    </SubScreen>
  );
}
