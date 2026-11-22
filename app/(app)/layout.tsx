import { BottomTabs } from "@/components/BottomTabs";
import { InstallHint } from "@/components/InstallHint";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto w-full max-w-[640px] flex-1 pt-safe pb-tabs">
        <InstallHint />
        {children}
      </main>
      <BottomTabs />
    </>
  );
}
