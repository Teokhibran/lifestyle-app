"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { weekStart } from "@/lib/dates";

type Result = { inserted: number; updated: number; skipped: number; errors: { line: number; id?: string; message: string }[] };

function Importer({ title, endpoint, hint }: { title: string; endpoint: string; hint: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    setResult(null);
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(endpoint, { method: "POST", body }).catch(() => null);
    setBusy(false);
    const j = await res?.json().catch(() => null);
    if (!res?.ok) return setError(j?.error ?? "Upload failed. Check your connection.");
    setResult(j as Result);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
      <h2 className="font-medium">{title}</h2>
      <p className="text-sm text-muted">{hint}</p>
      <label className={`btn-secondary flex cursor-pointer items-center justify-center ${busy ? "opacity-60" : ""}`}>
        {busy ? "Importing…" : "Choose CSV file"}
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) upload(f);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {result && (
        <div role="status" className="text-sm">
          <p>
            <strong>{result.inserted}</strong> inserted · <strong>{result.updated}</strong> updated ·{" "}
            <strong>{result.errors.length ? result.skipped : 0}</strong> errors
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-red-600 dark:text-red-400">
              {result.errors.map((e, i) => (
                <li key={i}>
                  Line {e.line}
                  {e.id ? ` (${e.id})` : ""}: {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ImportExport({ today, foodsCount }: { today: string; foodsCount: number }) {
  const [week, setWeek] = useState(weekStart(today));
  return (
    <div className="flex flex-col gap-4">
      <Importer
        title="Import food log CSV"
        endpoint="/api/import/csv"
        hint="A weekly CSV from the old tracker (eats-week-….csv). Rows are matched by id, so importing a file again updates rows instead of adding copies."
      />
      <Importer
        title="Import saved foods CSV"
        endpoint="/api/import/foods"
        hint={`Columns id, name, serving, aliases (separated by ;), nutrients, cost, currency. You have ${foodsCount} saved foods.`}
      />
      <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
        <h2 className="font-medium">Export CSV</h2>
        <p className="text-sm text-muted">Same columns as the old tracker. Pick any day in the week.</p>
        <input
          type="date"
          value={week}
          onChange={(e) => e.target.value && setWeek(weekStart(e.target.value))}
          className="field"
          aria-label="Week to export"
        />
        <a href={`/api/export/csv?weekStart=${week}`} className="btn-primary flex items-center justify-center">
          Export week of {week}
        </a>
        <a href="/api/export/csv" className="btn-secondary flex items-center justify-center">
          Export everything
        </a>
      </div>
    </div>
  );
}
