import { describe, expect, it } from "vitest";
import { totalChapterVIA } from "./deductions";
import type { Deductions, OtherSourcesIncome } from "../model/return";
import type { InterestDeductionConfig } from "../config/types";

/** Matches the old-regime `interestDeduction` in every AY config. */
const INTEREST_CFG: InterestDeductionConfig = {
  s80TTA: 10000,
  s80TTB: { cap: 50000, minAge: 60 },
};

const NO_DEDUCTIONS: Deductions = {
  s80C: 0,
  s80CCD1B: 0,
  s80CCD2: 0,
  s80D: 0,
  s80TTA: 0,
  s80TTB: 0,
  s80G: 0,
  other: 0,
};

const NO_OTHER: OtherSourcesIncome = {
  savingsInterest: 0,
  fixedDepositInterest: 0,
  dividends: 0,
  other: 0,
};

describe("totalChapterVIA — 80TTA vs 80TTB interest deduction", () => {
  it("gives a senior ₹50,000 under 80TTB against ₹60,000 total interest (issue case)", () => {
    // Resident senior (age 65), savings ₹20,000 + FD ₹40,000 = ₹60,000 interest.
    // 80TTB claim is capped at ₹50,000; both the cap and the actual interest exceed
    // it → deduction ₹50,000.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTA: 10000, s80TTB: 50000 };
    const other: OtherSourcesIncome = {
      ...NO_OTHER,
      savingsInterest: 20000,
      fixedDepositInterest: 40000,
    };
    expect(totalChapterVIA(deductions, other, INTEREST_CFG, 65, true)).toBe(50000);
  });

  it("counts FD interest for 80TTB even with zero savings interest", () => {
    // A senior with only ₹40,000 of FD interest gets ₹40,000 under 80TTB (below the
    // cap). Under 80TTA they would have got ₹0, since 80TTA is savings-only.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTB: 50000 };
    const other: OtherSourcesIncome = { ...NO_OTHER, fixedDepositInterest: 40000 };
    expect(totalChapterVIA(deductions, other, INTEREST_CFG, 70, true)).toBe(40000);
  });

  it("limits a non-senior to 80TTA (savings only, ₹10,000 cap)", () => {
    // Age 45, savings ₹8,000 + FD ₹40,000. 80TTA applies to savings only, capped at
    // ₹10,000, further limited to the ₹8,000 actually earned → ₹8,000. FD is ignored.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTA: 10000, s80TTB: 50000 };
    const other: OtherSourcesIncome = {
      ...NO_OTHER,
      savingsInterest: 8000,
      fixedDepositInterest: 40000,
    };
    expect(totalChapterVIA(deductions, other, INTEREST_CFG, 45, true)).toBe(8000);
  });

  it("denies 80TTB to a non-resident senior (falls back to 80TTA)", () => {
    // The higher senior interest deduction is resident-only. An NRI aged 65 with
    // savings ₹30,000 + FD ₹30,000 gets only 80TTA: ₹10,000 (savings, capped).
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTA: 10000, s80TTB: 50000 };
    const other: OtherSourcesIncome = {
      ...NO_OTHER,
      savingsInterest: 30000,
      fixedDepositInterest: 30000,
    };
    expect(totalChapterVIA(deductions, other, INTEREST_CFG, 65, false)).toBe(10000);
  });

  it("uses 80TTA when age is unknown (null DOB)", () => {
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTA: 10000, s80TTB: 50000 };
    const other: OtherSourcesIncome = {
      ...NO_OTHER,
      savingsInterest: 5000,
      fixedDepositInterest: 40000,
    };
    expect(totalChapterVIA(deductions, other, INTEREST_CFG, null, true)).toBe(5000);
  });

  it("sums the interest deduction with the other capped components", () => {
    // Senior; 80C over-cap ₹2,00,000 → ₹1,50,000; 80CCD1B ₹50,000; 80D ₹25,000;
    // 80TTB ₹50,000 (interest ₹60,000). Total = 150000+50000+25000+50000 = 275000.
    const deductions: Deductions = {
      ...NO_DEDUCTIONS,
      s80C: 200000,
      s80CCD1B: 50000,
      s80D: 25000,
      s80TTB: 50000,
    };
    const other: OtherSourcesIncome = { ...NO_OTHER, fixedDepositInterest: 60000 };
    expect(totalChapterVIA(deductions, other, INTEREST_CFG, 65, true)).toBe(275000);
  });
});
