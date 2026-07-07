import type { TaxConfig } from "./types";

/**
 * Assessment Year 2026-27 (Financial Year 2025-26).
 *
 * New-regime slabs & rebate reflect Budget 2025:
 *   - revised slabs (0-4L nil ... >24L 30%)
 *   - standard deduction Rs 75,000
 *   - 87A: total income up to Rs 12,00,000 -> tax nil (max rebate Rs 60,000)
 *
 * Old regime is unchanged from prior years.
 * Cross-check every figure against the official IT Dept calculator before relying on it.
 */
export const AY_2026_27: TaxConfig = {
  assessmentYear: "2026-27",
  financialYear: "2025-26",
  cessRate: 0.04,

  new: {
    slabs: [
      { upTo: 400000, rate: 0 },
      { upTo: 800000, rate: 0.05 },
      { upTo: 1200000, rate: 0.1 },
      { upTo: 1600000, rate: 0.15 },
      { upTo: 2000000, rate: 0.2 },
      { upTo: 2400000, rate: 0.25 },
      { upTo: null, rate: 0.3 },
    ],
    standardDeduction: 75000,
    rebate: { totalIncomeLimit: 1200000, maxRebate: 60000 },
    surchargeBands: [
      { incomeAbove: 5000000, rate: 0.1 },
      { incomeAbove: 10000000, rate: 0.15 },
      { incomeAbove: 20000000, rate: 0.25 },
    ],
    surchargeCap: 0.25,
    // Surcharge on STCG 111A / LTCG 112A is separately capped at 15%.
    cgSurchargeCap: 0.15,
    allowsChapterVIA: false,
    // 80CCD(2): employer NPS deductible up to 14% of salary (basic + DA) under
    // the new regime, for all employees (Finance Act 2024).
    s80CCD2Rate: 0.14,
  },

  old: {
    slabs: [
      { upTo: 250000, rate: 0 },
      { upTo: 500000, rate: 0.05 },
      { upTo: 1000000, rate: 0.2 },
      { upTo: null, rate: 0.3 },
    ],
    seniorSlabs: [
      // Senior citizen (age 60–80): basic exemption ₹3,00,000.
      {
        minAge: 60,
        slabs: [
          { upTo: 300000, rate: 0 },
          { upTo: 500000, rate: 0.05 },
          { upTo: 1000000, rate: 0.2 },
          { upTo: null, rate: 0.3 },
        ],
      },
      // Super-senior citizen (age 80+): basic exemption ₹5,00,000 (no 5% band).
      {
        minAge: 80,
        slabs: [
          { upTo: 500000, rate: 0 },
          { upTo: 1000000, rate: 0.2 },
          { upTo: null, rate: 0.3 },
        ],
      },
    ],
    standardDeduction: 50000,
    rebate: { totalIncomeLimit: 500000, maxRebate: 12500 },
    surchargeBands: [
      { incomeAbove: 5000000, rate: 0.1 },
      { incomeAbove: 10000000, rate: 0.15 },
      { incomeAbove: 20000000, rate: 0.25 },
      { incomeAbove: 50000000, rate: 0.37 },
    ],
    surchargeCap: null,
    // Surcharge on STCG 111A / LTCG 112A is separately capped at 15%.
    cgSurchargeCap: 0.15,
    allowsChapterVIA: true,
    // 80CCD(2): employer NPS deductible up to 10% of salary (basic + DA) under
    // the old regime for non-government employees.
    s80CCD2Rate: 0.1,
    // 80TTA: ₹10,000 on savings-bank interest (non-seniors). 80TTB: ₹50,000 on
    // all interest income for resident senior citizens (age ≥ 60).
    interestDeduction: {
      s80TTA: 10000,
      s80TTB: { cap: 50000, minAge: 60 },
    },
    // 80C: ₹1,50,000; 80CCD(1B) additional NPS: ₹50,000.
    // 80D: ₹25,000 (self/family below 60), ₹50,000 from age 60 (senior).
    // 80G: deduction restricted to 10% of gross total income (§80G(4) limit).
    chapterVIACaps: {
      s80C: 150000,
      s80CCD1B: 50000,
      s80D: { self: 25000, senior: 50000, seniorMinAge: 60 },
      s80G: { qualifyingLimitRate: 0.1 },
    },
  },

  capitalGains: {
    rateChangeDate: "2024-07-23",
    // FY 2025-26 is entirely post-change, but keep both for a shared engine path.
    stcg111A: { pre: 0.15, post: 0.2 },
    ltcg112A: {
      pre: { rate: 0.1, exemption: 100000 },
      post: { rate: 0.125, exemption: 125000 },
    },
    ltcg112: { pre: 0.2, post: 0.125 },
  },
};
