import { describe, expect, it } from "vite-plus/test";
import { roundIncome288A } from "./round288A";

describe("roundIncome288A — Section 288A ten-rupee rounding of total income", () => {
  it("leaves exact multiples of ten unchanged", () => {
    expect(roundIncome288A(0)).toBe(0);
    expect(roundIncome288A(10)).toBe(10);
    expect(roundIncome288A(1200000)).toBe(1200000);
  });

  it("rounds down when the last figure is less than five", () => {
    expect(roundIncome288A(4)).toBe(0);
    expect(roundIncome288A(12344)).toBe(12340);
    expect(roundIncome288A(1300004)).toBe(1300000);
  });

  it("rounds up when the last figure is five or more (half up)", () => {
    expect(roundIncome288A(5)).toBe(10);
    expect(roundIncome288A(6)).toBe(10);
    expect(roundIncome288A(12345)).toBe(12350);
    expect(roundIncome288A(12346)).toBe(12350);
    expect(roundIncome288A(1300006)).toBe(1300010);
  });

  it("floors non-positive income at zero", () => {
    expect(roundIncome288A(-3)).toBe(0);
    expect(roundIncome288A(-100)).toBe(0);
  });
});
