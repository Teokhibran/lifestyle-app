export function Screen({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 px-4 pt-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </section>
  );
}
