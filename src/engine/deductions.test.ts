import { describe, expect, it } from "vitest";
import { chapterVIABreakdown, totalChapterVIA } from "./deductions";
import type { Deductions, OtherSourcesIncome } from "../model/return";
import type {
  ChapterVIACapsConfig,
  InterestDeductionConfig,
} from "../config/types";

/** Matches the old-regime `interestDeduction` in every AY config. */
const INTEREST_CFG: InterestDeductionConfig = {
  s80TTA: 10000,
  s80TTB: { cap: 50000, minAge: 60 },
};

/** Matches the old-regime `chapterVIACaps` in every AY config. */
const CAPS: ChapterVIACapsConfig = {
  s80C: 150000,
  s80CCD1B: 50000,
  s80D: { self: 25000, senior: 50000, seniorMinAge: 60 },
  s80G: { qualifyingLimitRate: 0.1 },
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

/** A gross-total-income base large enough that the 80G qualifying limit does not
 *  bind in the interest/80D tests below (no 80G is claimed there). */
const GTI = 1000000;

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
    expect(totalChapterVIA(deductions, other, GTI, CAPS, INTEREST_CFG, 65, true)).toBe(
      50000,
    );
  });

  it("counts FD interest for 80TTB even with zero savings interest", () => {
    // A senior with only ₹40,000 of FD interest gets ₹40,000 under 80TTB (below the
    // cap). Under 80TTA they would have got ₹0, since 80TTA is savings-only.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTB: 50000 };
    const other: OtherSourcesIncome = { ...NO_OTHER, fixedDepositInterest: 40000 };
    expect(totalChapterVIA(deductions, other, GTI, CAPS, INTEREST_CFG, 70, true)).toBe(
      40000,
    );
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
    expect(totalChapterVIA(deductions, other, GTI, CAPS, INTEREST_CFG, 45, true)).toBe(
      8000,
    );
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
    expect(totalChapterVIA(deductions, other, GTI, CAPS, INTEREST_CFG, 65, false)).toBe(
      10000,
    );
  });

  it("uses 80TTA when age is unknown (null DOB)", () => {
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80TTA: 10000, s80TTB: 50000 };
    const other: OtherSourcesIncome = {
      ...NO_OTHER,
      savingsInterest: 5000,
      fixedDepositInterest: 40000,
    };
    expect(totalChapterVIA(deductions, other, GTI, CAPS, INTEREST_CFG, null, true)).toBe(
      5000,
    );
  });

  it("sums the interest deduction with the other capped components", () => {
    // Senior; 80C over-cap ₹2,00,000 → ₹1,50,000; 80CCD1B ₹50,000; 80D ₹25,000
    // (below the ₹50,000 senior cap); 80TTB ₹50,000 (interest ₹60,000).
    // Total = 150000+50000+25000+50000 = 275000.
    const deductions: Deductions = {
      ...NO_DEDUCTIONS,
      s80C: 200000,
      s80CCD1B: 50000,
      s80D: 25000,
      s80TTB: 50000,
    };
    const other: OtherSourcesIncome = { ...NO_OTHER, fixedDepositInterest: 60000 };
    expect(totalChapterVIA(deductions, other, GTI, CAPS, INTEREST_CFG, 65, true)).toBe(
      275000,
    );
  });
});

describe("totalChapterVIA — 80D medical-insurance cap (issue #4)", () => {
  it("caps a non-senior's 80D at ₹25,000 (issue case: ₹40,000 → ₹25,000)", () => {
    // Age 45 (< 60): the self/family limit is ₹25,000, so a ₹40,000 claim is
    // trimmed to ₹25,000. No other deductions → total ₹25,000.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80D: 40000 };
    expect(totalChapterVIA(deductions, NO_OTHER, GTI, CAPS, INTEREST_CFG, 45, true)).toBe(
      25000,
    );
  });

  it("allows a senior's 80D up to ₹50,000", () => {
    // Age 65 (≥ 60): the senior limit is ₹50,000, so a ₹50,000 claim passes in full.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80D: 50000 };
    expect(totalChapterVIA(deductions, NO_OTHER, GTI, CAPS, INTEREST_CFG, 65, true)).toBe(
      50000,
    );
  });

  it("caps a senior's 80D at ₹50,000 (₹70,000 → ₹50,000)", () => {
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80D: 70000 };
    expect(totalChapterVIA(deductions, NO_OTHER, GTI, CAPS, INTEREST_CFG, 65, true)).toBe(
      50000,
    );
  });

  it("uses the non-senior ₹25,000 limit when age is unknown (null DOB)", () => {
    // A blank DOB cannot establish senior status, so the conservative ₹25,000
    // limit applies: ₹40,000 → ₹25,000.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80D: 40000 };
    expect(
      totalChapterVIA(deductions, NO_OTHER, GTI, CAPS, INTEREST_CFG, null, true),
    ).toBe(25000);
  });

  it("applies the senior 80D limit regardless of residency (not residency-gated)", () => {
    // Unlike 80TTB, the 80D senior uplift has no residency condition: an NRI aged 65
    // still gets the ₹50,000 band, so ₹50,000 passes in full.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80D: 50000 };
    expect(
      totalChapterVIA(deductions, NO_OTHER, GTI, CAPS, INTEREST_CFG, 65, false),
    ).toBe(50000);
  });
});

describe("totalChapterVIA — 80G donation qualifying limit (issue #4)", () => {
  it("caps 80G at 10% of gross total income (issue case: ₹1,00,000 → ₹50,000)", () => {
    // GTI ₹5,00,000 → qualifying limit = 10% = ₹50,000. A ₹1,00,000 donation is
    // trimmed to the ₹50,000 limit; no other deductions → total ₹50,000.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80G: 100000 };
    expect(
      totalChapterVIA(deductions, NO_OTHER, 500000, CAPS, INTEREST_CFG, 45, true),
    ).toBe(50000);
  });

  it("allows a donation below the 10% limit in full", () => {
    // GTI ₹10,00,000 → limit ₹1,00,000. A ₹40,000 donation is under the limit and
    // passes in full.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80G: 40000 };
    expect(
      totalChapterVIA(deductions, NO_OTHER, 1000000, CAPS, INTEREST_CFG, 45, true),
    ).toBe(40000);
  });

  it("floors the qualifying limit to whole rupees", () => {
    // GTI ₹9,55,555 → 10% = ₹95,555.5 → floored to ₹95,555. A ₹2,00,000 donation is
    // capped at that floored limit.
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80G: 200000 };
    expect(
      totalChapterVIA(deductions, NO_OTHER, 955555, CAPS, INTEREST_CFG, 45, true),
    ).toBe(95555);
  });

  it("allows no 80G deduction when gross total income is zero", () => {
    const deductions: Deductions = { ...NO_DEDUCTIONS, s80G: 100000 };
    expect(totalChapterVIA(deductions, NO_OTHER, 0, CAPS, INTEREST_CFG, 45, true)).toBe(
      0,
    );
  });
});

describe("chapterVIABreakdown — engine-allowed per-section itemisation (issue #36)", () => {
  it("exposes each section at its capped amount, summing to total (80CCD2 left to caller)", () => {
    // Non-senior, GTI ₹5,00,000 (80G base). Over-cap claims on every fixed-ceiling
    // section plus savings interest for 80TTA:
    //   80C     2,00,000 -> 1,50,000    80CCD1B 60,000 -> 50,000
    //   80D       40,000 ->   25,000    80G   1,00,000 -> 10% x 5,00,000 = 50,000
    //   80TTA     10,000 -> min(10,000, 10,000, 8,000 savings) = 8,000
    //   other      3,000 -> 3,000
    // total = 1,50,000+50,000+25,000+50,000+8,000+3,000 = 2,86,000. s80CCD2 stays 0.
    const deductions: Deductions = {
      ...NO_DEDUCTIONS,
      s80C: 200000,
      s80CCD1B: 60000,
      s80D: 40000,
      s80G: 100000,
      s80TTA: 10000,
      other: 3000,
    };
    const other: OtherSourcesIncome = { ...NO_OTHER, savingsInterest: 8000 };
    const bd = chapterVIABreakdown(deductions, other, 500000, CAPS, INTEREST_CFG, 45, true);
    expect(bd).toEqual({
      s80C: 150000,
      s80CCD1B: 50000,
      s80D: 25000,
      s80G: 50000,
      s80CCD2: 0,
      interest: 8000,
      other: 3000,
      total: 286000,
    });
    const summed =
      bd.s80C + bd.s80CCD1B + bd.s80D + bd.s80G + bd.s80CCD2 + bd.interest + bd.other;
    expect(summed).toBe(bd.total);
  });
});
