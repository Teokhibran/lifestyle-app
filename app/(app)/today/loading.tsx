import { Screen } from "@/components/Screen";

// Shown instantly while a day loads.
export default function Loading() {
  return (
    <Screen title="Today">
      <div aria-busy className="flex animate-pulse flex-col gap-4" aria-label="Loading">
        <div className="h-11 rounded-xl bg-surface" />
        <div className="h-40 rounded-xl bg-surface" />
        <div className="h-12 rounded-xl bg-surface" />
        <div className="h-48 rounded-xl bg-surface" />
      </div>
    </Screen>
  );
}
