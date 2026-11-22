import { Screen } from "@/components/Screen";

export const metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <Screen title="Today">
      <p className="text-muted">Totals for today will show here.</p>
    </Screen>
  );
}
