// CSV import/export with the old tracker's fixed header (docs/03-data-model.md, docs/07-migration.md).

import {
  MEALS,
  MEAL_LETTER,
  NUTRIENT_KEYS,
  SOURCES,
  lbToKg,
  type EntryFields,
  type Meal,
  type Source,
} from "./entries";
import { isIsoDate } from "./dates";

export const CSV_HEADER = [
  "id",
  "date",
  "meal",
  "item",
  "qty",
  "unit",
  "source",
  "cost",
  "currency",
  ...NUTRIENT_KEYS,
  "notes",
] as const;

// ---------------------------------------------------------------------------
// Low-level CSV (RFC 4180: quotes, doubled quotes, commas and newlines inside quotes)
// ---------------------------------------------------------------------------

/** Splits CSV text into records. Each record keeps the 1-based line it started on. */
export function parseRecords(text: string): Array<{ line: number; cells: string[] }> {
  const s = text.replace(/^﻿/, "");
  const out: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let startLine = 1;
  let i = 0;

  const endRecord = () => {
    cells.push(cell);
    // Skip blank lines.
    if (!(cells.length === 1 && cells[0] === "")) out.push({ line: startLine, cells });
    cells = [];
    cell = "";
  };

  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      if (c === "\n") line++;
      cell += c;
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i++;
    } else if (c === ",") {
      cells.push(cell);
      cell = "";
      i++;
    } else if (c === "\r" || c === "\n") {
      endRecord();
      if (c === "\r" && s[i + 1] === "\n") i++;
      i++;
      line++;
      startLine = line;
    } else {
      cell += c;
      i++;
    }
  }
  if (cell !== "" || cells.length) endRecord();
  return out;
}

function quote(v: string): string {
  return /[",\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

export type CsvError = { line: number; id?: string; message: string };
export type ParsedCsv = { rows: Array<EntryFields & { line: number }>; errors: CsvError[] };

// A lone "~" in notes ("~", "free ~", "~ composition guessed") also marks a guessed portion.
const NOTES_APPROX = /(^|[\s,;])~($|[\s,;])/;

function num(raw: string, col: string): number | null {
  const t = raw.trim();
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n)) throw new Error(`${col} is not a number: "${raw}"`);
  return n;
}

function str(raw: string): string | null {
  const t = raw.trim();
  return t === "" ? null : t;
}

export function parseCsv(text: string): ParsedCsv {
  const records = parseRecords(text);
  const errors: CsvError[] = [];
  const rows: ParsedCsv["rows"] = [];

  if (!records.length) return { rows, errors: [{ line: 1, message: "The file is empty." }] };

  const header = records[0].cells.map((h) => h.trim());
  if (header.join(",") !== CSV_HEADER.join(",")) {
    return {
      rows,
      errors: [{ line: 1, message: `Header must be exactly: ${CSV_HEADER.join(",")}` }],
    };
  }

  const seen = new Set<string>();
  for (const { line, cells } of records.slice(1)) {
    const get = (col: (typeof CSV_HEADER)[number]) => cells[CSV_HEADER.indexOf(col)] ?? "";
    const id = get("id").trim();
    try {
      if (cells.length !== CSV_HEADER.length) {
        throw new Error(`expected ${CSV_HEADER.length} columns, got ${cells.length}`);
      }
      if (!id) throw new Error("id is empty");
      if (seen.has(id)) throw new Error(`duplicate id ${id}`);

      const date = get("date").trim();
      if (!isIsoDate(date)) throw new Error(`date must be YYYY-MM-DD: "${date}"`);

      const meal = get("meal").trim().toLowerCase() as Meal;
      if (!MEALS.includes(meal)) throw new Error(`unknown meal "${get("meal")}"`);

      let item = get("item").trim();
      let approx = false;
      if (item.startsWith("~")) {
        approx = true;
        item = item.slice(1).trim();
      }
      if (!item) throw new Error("item is empty");

      const notes = str(get("notes"));
      if (notes && NOTES_APPROX.test(notes)) approx = true;

      let source = str(get("source"))?.toLowerCase() ?? null;
      if (source && !(SOURCES as readonly string[]).includes(source)) {
        throw new Error(`unknown source "${source}"`);
      }
      if (meal === "grocery") source = "grocery";
      if (meal === "weight") source = null;

      let qty = num(get("qty"), "qty");
      let unit = str(get("unit"));
      let finalNotes = notes;
      if (meal === "weight" && qty != null && unit?.toLowerCase() === "lb") {
        finalNotes = notes ? `${qty} lb; ${notes}` : `${qty} lb`;
        qty = Math.round(lbToKg(qty) * 10) / 10;
        unit = "kg";
      }

      const nutrients = Object.fromEntries(
        NUTRIENT_KEYS.map((k) => [k, num(get(k), k)]),
      ) as Record<(typeof NUTRIENT_KEYS)[number], number | null>;

      rows.push({
        line,
        legacy_id: id,
        date,
        meal,
        item,
        qty,
        unit,
        source: source as Source | null,
        cost: num(get("cost"), "cost"),
        currency: str(get("currency"))?.toUpperCase() ?? null,
        ...nutrients,
        notes: finalNotes,
        approx,
      });
      seen.add(id);
    } catch (e) {
      errors.push({ line, id: id || undefined, message: (e as Error).message });
    }
  }
  return { rows, errors };
}

/** Gives rows without a legacy id one like 2026-11-14-L3 (date, meal letter, next free number). */
export function fillLegacyIds<T extends Pick<EntryFields, "legacy_id" | "date" | "meal">>(
  rows: T[],
  taken: Iterable<string> = [],
): T[] {
  const used = new Set<string>(taken);
  rows.forEach((r) => r.legacy_id && used.add(r.legacy_id));
  return rows.map((r) => {
    if (r.legacy_id) return r;
    const prefix = `${r.date}-${MEAL_LETTER[r.meal]}`;
    let n = 1;
    while (used.has(`${prefix}${n}`)) n++;
    used.add(`${prefix}${n}`);
    return { ...r, legacy_id: `${prefix}${n}` };
  });
}

function cellFor(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  return quote(String(v));
}

/** Rows to CSV text with the fixed header. Approx rows get a leading "~" on item. */
export function toCsv(entries: Array<Omit<EntryFields, never>>): string {
  const rows = fillLegacyIds(entries);
  const lines = [CSV_HEADER.join(",")];
  for (const e of rows) {
    const item = e.approx && !e.item.startsWith("~") ? `~${e.item}` : e.item;
    const record: Record<(typeof CSV_HEADER)[number], unknown> = {
      ...e,
      id: e.legacy_id,
      item,
    } as never;
    lines.push(CSV_HEADER.map((col) => cellFor(record[col])).join(","));
  }
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------------------
// Saved foods CSV (old tracker export: id,name,serving,aliases,<nutrients...>,cost,currency)
// ---------------------------------------------------------------------------

export type FoodFields = {
  slug: string;
  name: string;
  serving: string | null;
  aliases: string[];
  cost: number | null;
  currency: string | null;
  source_default: "home" | "out" | null;
} & Partial<Record<(typeof NUTRIENT_KEYS)[number], number | null>>;

const FOOD_COLUMNS = new Set<string>([
  "id",
  "slug",
  "name",
  "serving",
  "aliases",
  "cost",
  "currency",
  "source_default",
  ...NUTRIENT_KEYS,
]);

export function parseFoodsCsv(text: string): { rows: FoodFields[]; errors: CsvError[] } {
  const records = parseRecords(text);
  const errors: CsvError[] = [];
  const rows: FoodFields[] = [];
  if (!records.length) return { rows, errors: [{ line: 1, message: "The file is empty." }] };

  const header = records[0].cells.map((h) => h.trim().toLowerCase());
  const unknown = header.filter((h) => !FOOD_COLUMNS.has(h));
  if (unknown.length) {
    return { rows, errors: [{ line: 1, message: `Unknown columns: ${unknown.join(", ")}` }] };
  }
  if (!header.includes("name") || !(header.includes("id") || header.includes("slug"))) {
    return { rows, errors: [{ line: 1, message: "Needs an id (or slug) and a name column." }] };
  }

  for (const { line, cells } of records.slice(1)) {
    const get = (col: string) => {
      const i = header.indexOf(col);
      return i < 0 ? "" : (cells[i] ?? "");
    };
    const slug = (get("slug") || get("id")).trim();
    try {
      if (cells.length !== header.length) {
        throw new Error(`expected ${header.length} columns, got ${cells.length}`);
      }
      if (!slug) throw new Error("id is empty");
      const name = get("name").trim();
      if (!name) throw new Error("name is empty");
      const src = str(get("source_default"))?.toLowerCase() ?? null;
      if (src && src !== "home" && src !== "out") throw new Error(`unknown source_default "${src}"`);
      const row: FoodFields = {
        slug,
        name,
        serving: str(get("serving")),
        aliases: get("aliases")
          .split(/[;|]/)
          .map((a) => a.trim())
          .filter(Boolean),
        cost: num(get("cost"), "cost"),
        currency: str(get("currency"))?.toUpperCase() ?? null,
        source_default: src as FoodFields["source_default"],
      };
      for (const k of NUTRIENT_KEYS) if (header.includes(k)) row[k] = num(get(k), k);
      rows.push(row);
    } catch (e) {
      errors.push({ line, id: slug || undefined, message: (e as Error).message });
    }
  }
  return { rows, errors };
}
