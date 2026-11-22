import { Screen } from "@/components/Screen";

export const metadata = { title: "Log" };

export default function LogPage() {
  return (
    <Screen title="Log">
      <p className="text-muted">Type what you ate, lifted or weigh. Or send a receipt.</p>
    </Screen>
  );
}
