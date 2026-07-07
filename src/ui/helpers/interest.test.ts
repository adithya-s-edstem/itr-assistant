import { describe, it, expect } from "vite-plus/test";
import { sumAmounts } from "./interest";

describe("sumAmounts", () => {
  it("sums positive amounts", () => {
    expect(sumAmounts([1000, 2500, 500])).toBe(4000);
  });

  it("ignores blanks, NaN and negatives", () => {
    expect(sumAmounts([1000, undefined, null, NaN, -300])).toBe(1000);
  });

  it("is zero for an empty list", () => {
    expect(sumAmounts([])).toBe(0);
  });
});
