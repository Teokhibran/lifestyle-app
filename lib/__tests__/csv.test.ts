import { describe, expect, it } from "vitest";
import { CSV_HEADER, fillLegacyIds, parseCsv, parseFoodsCsv, parseRecords, toCsv } from "../csv";

const H = CSV_HEADER.join(",");
const blanks = (n: number) => ",".repeat(n);

// Rows in the exported form (approx shown as "~" on item).
const SAMPLE = [
  H,
  `2026-11-09-L1,2026-11-09,lunch,"Subway Protein Pocket, Peppercorn Ranch Chicken",1,pc,out,4.45,USD,330,24,,,2${blanks(13)},"$3.99 + tax; menu 330 kcal, 24 g"`,
  `2026-11-09-D2,2026-11-09,dinner,~Beans,100,g,home,0.4,USD,115,7,,,6${blanks(13)},~`,
  `2026-11-04-G1,2026-11-04,grocery,Aldi,,,grocery,45.89,USD${blanks(18)},"chicken family pack, eggs, ""Elevation"" whey"`,
  `2026-11-14-W1,2026-11-14,weight,Body weight,74.4,kg,,,${blanks(18)},164 lb`,
  `2026-11-07-S1,2026-11-07,snack,French fries,10,pc,out,,,150,2${blanks(16)},cost unknown`,
  "",
].join("\n");

describe("parseCsv", () => {
  it("parses the sample", () => {
    const { rows, errors } = parseCsv(SAMPLE);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(5);
    const subway = rows[0];
    expect(subway.legacy_id).toBe("2026-11-09-L1");
    expect(subway.item).toBe("Subway Protein Pocket, Peppercorn Ranch Chicken");
    expect(subway.cost).toBe(4.45);
    expect(subway.fiber_g).toBe(2);
    expect(subway.carbs_g).toBeNull();
    expect(subway.approx).toBe(false);
  });

  it("parses ~ on item and a lone ~ in notes as approx", () => {
    const { rows } = parseCsv(SAMPLE);
    expect(rows[1].item).toBe("Beans");
    expect(rows[1].approx).toBe(true);
    const free = parseCsv(
      [H, `x1,2026-11-13,lunch,Tuna,1,pc,out,0,USD,270,14${blanks(16)},free ~`].join("\n"),
    ).rows[0];
    expect(free.approx).toBe(true);
    expect(free.cost).toBe(0);
    const range = parseCsv(
      [H, `x2,2026-11-06,dinner,Hot pot,1,serving,out,0,USD,600,30${blanks(16)},"free, ~500-700 kcal"`].join("\n"),
    ).rows[0];
    expect(range.approx).toBe(false);
  });

  it("sets grocery and weight sources, keeps empty as null", () => {
    const { rows } = parseCsv(SAMPLE);
    expect(rows[2].source).toBe("grocery");
    expect(rows[2].qty).toBeNull();
    expect(rows[2].notes).toBe('chicken family pack, eggs, "Elevation" whey');
    expect(rows[3].source).toBeNull();
    expect(rows[3].qty).toBe(74.4);
    expect(rows[4].cost).toBeNull();
    expect(rows[4].currency).toBeNull();
  });

  it("converts weight in lb to kg", () => {
    const { rows } = parseCsv([H, `w,2026-11-15,weight,Body weight,164,lb,,,${blanks(18)},`].join("\n"));
    expect(rows[0].qty).toBe(74.4);
    expect(rows[0].unit).toBe("kg");
    expect(rows[0].notes).toBe("164 lb");
  });

  it("rejects a wrong header", () => {
    const { rows, errors } = parseCsv("id,date,meal\n1,2,3");
    expect(rows).toEqual([]);
    expect(errors[0].message).toMatch(/Header/);
  });

  it("reports bad rows with line numbers and keeps the good ones", () => {
    const text = [
      H,
      `a,2026-13-01,lunch,X,1,g,home,,${blanks(18)},`,
      `b,2026-11-01,brunch,X,1,g,home,,${blanks(18)},`,
      `c,2026-11-01,lunch,X,abc,g,home,,${blanks(18)},`,
      `,2026-11-01,lunch,X,1,g,home,,${blanks(18)},`,
      `d,2026-11-01,lunch,X,1,g,home`,
      `e,2026-11-01,lunch,Fine,1,g,home,,${blanks(18)},`,
      `e,2026-11-01,lunch,Dup,1,g,home,,${blanks(18)},`,
    ].join("\n");
    const { rows, errors } = parseCsv(text);
    expect(rows.map((r) => r.legacy_id)).toEqual(["e"]);
    expect(errors.map((e) => e.line)).toEqual([2, 3, 4, 5, 6, 8]);
    expect(errors[0].message).toMatch(/date/);
    expect(errors[1].message).toMatch(/meal/);
    expect(errors[2].message).toMatch(/qty/);
  });
});

describe("toCsv", () => {
  it("round-trips: toCsv(parseCsv(x)) equals x", () => {
    const { rows } = parseCsv(SAMPLE);
    expect(toCsv(rows)).toBe(SAMPLE);
  });

  it("writes CRLF input back with LF and handles a BOM", () => {
    const crlf = "﻿" + SAMPLE.replace(/\n/g, "\r\n");
    expect(toCsv(parseCsv(crlf).rows)).toBe(SAMPLE);
  });

  it("generates ids for rows without one", () => {
    const rows = fillLegacyIds(
      [
        { legacy_id: null, date: "2026-11-14", meal: "lunch" as const },
        { legacy_id: "2026-11-14-L1", date: "2026-11-14", meal: "lunch" as const },
        { legacy_id: null, date: "2026-11-14", meal: "lunch" as const },
      ],
      ["2026-11-14-L2"],
    );
    expect(rows.map((r) => r.legacy_id)).toEqual(["2026-11-14-L3", "2026-11-14-L1", "2026-11-14-L4"]);
  });
});

describe("parseRecords", () => {
  it("keeps newlines inside quotes and tracks lines", () => {
    const r = parseRecords('a,b\n"x\ny",z\nq,r\n');
    expect(r).toEqual([
      { line: 1, cells: ["a", "b"] },
      { line: 2, cells: ["x\ny", "z"] },
      { line: 4, cells: ["q", "r"] },
    ]);
  });
});

describe("parseFoodsCsv", () => {
  it("parses the saved-foods export", () => {
    const text = [
      "id,name,serving,aliases,kcal,protein_g,carbs_g,fat_g,fiber_g,cost,currency",
      "whey-elevation,Whey (Aldi Elevation),1 scoop (31 g),whey; protein powder; scoop,120,24,3,1.5,0,0.82,USD",
      'chia-yogurt-pudding,"Chia pudding (500 g yogurt, 120 g chia)",100 g,chia pudding,120,10,,,5,0.48,USD',
    ].join("\n");
    const { rows, errors } = parseFoodsCsv(text);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({
      slug: "whey-elevation",
      aliases: ["whey", "protein powder", "scoop"],
      kcal: 120,
      fiber_g: 0,
      cost: 0.82,
    });
    expect(rows[1].carbs_g).toBeNull();
    expect(rows[1].sodium_mg).toBeUndefined();
  });
});
