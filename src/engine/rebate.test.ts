import { describe, expect, it } from "vite-plus/test";
import { rebate87A, rebateMarginalRelief } from "./rebate";
import { getConfig } from "../config";

// Rebate parameters come from the per-AY config, never hardcoded here.
//   new AY 2026-27: totalIncomeLimit 12,00,000, maxRebate 60,000
//   old AY 2025-26: totalIncomeLimit  5,00,000, maxRebate 12,500
const NEW_REBATE = getConfig("2026-27").new.rebate;
const OLD_REBATE = getConfig("2025-26").old.rebate;

describe("rebate87A — Section 87A rebate", () => {
  it("grants the full rebate when income is at the limit and tax exceeds the cap", () => {
    // Resident, total income exactly at the 12L limit, slab tax 60,000 → rebate is
    // min(slab tax 60,000, maxRebate 60,000) = 60,000.
    expect(rebate87A(1200000, 60000, NEW_REBATE, true)).toBe(60000);
  });

  it("limits the rebate to the slab tax when the tax is below the cap", () => {
    // Resident, income 4,00,000 (≤ 5L old limit), slab tax only 7,500 →
    // min(7,500, 12,500) = 7,500. The rebate never exceeds the tax it offsets.
    expect(rebate87A(400000, 7500, OLD_REBATE, true)).toBe(7500);
  });

  it("grants the old-regime 12,500 rebate at the 5L limit", () => {
    // Resident, income at the 5L limit, slab tax 12,500 → min(12,500, 12,500).
    expect(rebate87A(500000, 12500, OLD_REBATE, true)).toBe(12500);
  });

  it("denies the rebate when income is even ₹1 above the limit", () => {
    expect(rebate87A(1200001, 60000, NEW_REBATE, true)).toBe(0);
  });

  it("denies the rebate to a non-resident within the limit", () => {
    // 87A is resident-only. An NRI at the 12L limit gets nothing, even though a
    // resident with the same income would get the full 60,000.
    expect(rebate87A(1200000, 60000, NEW_REBATE, false)).toBe(0);
  });
});

describe("rebateMarginalRelief — relief just above the rebate limit", () => {
  it("caps normal tax to the excess income when tax exceeds it", () => {
    // Resident, income 12,10,000 → excess over 12L limit = 10,000. Slab tax 61,500
    // > 10,000, so relief = 61,500 − 10,000 = 51,500 (leaving net normal tax at the
    // 10,000 excess). Matches the computeReturn marginal-relief case.
    expect(rebateMarginalRelief(1210000, 61500, NEW_REBATE, true)).toBe(51500);
  });

  it("gives no relief once tax is at or below the excess income", () => {
    // Income 13,00,000 → excess 1,00,000. Slab tax 75,000 ≤ 1,00,000, so the
    // marginal-relief branch does not trigger.
    expect(rebateMarginalRelief(1300000, 75000, NEW_REBATE, true)).toBe(0);
  });

  it("gives no relief at or below the rebate limit (rebate handles that region)", () => {
    expect(rebateMarginalRelief(1200000, 60000, NEW_REBATE, true)).toBe(0);
  });

  it("denies marginal relief to a non-resident", () => {
    // Like the rebate itself, marginal relief is resident-only.
    expect(rebateMarginalRelief(1210000, 61500, NEW_REBATE, false)).toBe(0);
  });
});
