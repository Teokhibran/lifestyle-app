import Link from "next/link";

// A settings sub-page: back link to /settings and a title.
export function SubScreen({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 px-4 pt-2">
      <Link href="/settings" className="-ml-1 flex min-h-11 items-center self-start px-1 text-accent">
        ‹ Settings
      </Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </section>
  );
}
