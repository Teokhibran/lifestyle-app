import { describe, expect, it } from "vitest";
import { money } from "../format";

describe("money", () => {
  it("puts the minus sign before the symbol", () => {
    expect(money(-1.11)).toBe("−$1.11");
    expect(money(4.45)).toBe("$4.45");
    expect(money(-2, "JPY")).toBe("−2.00 JPY");
    expect(money(-0.001)).toBe("$0.00");
    expect(money(null)).toBe("–");
  });
});
