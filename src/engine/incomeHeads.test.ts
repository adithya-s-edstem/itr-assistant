import { describe, expect, it } from "vite-plus/test";
import {
  aggregateNormalIncome,
  businessIncome,
  housePropertyIncome,
  otherSourcesIncome,
  salaryIncome,
  totalHousePropertyIncome,
} from "./incomeHeads";
import { getConfig } from "../config";
import type {
  BusinessIncome,
  HouseProperty,
  OtherSourcesIncome,
  SalaryIncome,
} from "../model/return";

// Standard deductions come from config: new AY 2026-27 = 75,000; old = 50,000.
const NEW_CFG = getConfig("2026-27").new;
const OLD_CFG = getConfig("2026-27").old;

function salary(overrides: Partial<SalaryIncome> = {}): SalaryIncome {
  return { grossSalary: 0, exemptAllowances: 0, professionalTax: 0, basicSalary: 0, ...overrides };
}

describe("salaryIncome", () => {
  it("applies the new-regime standard deduction and ignores professional tax", () => {
    // Gross 10,00,000, no exempt allowances. New regime: 75,000 std deduction;
    // professional tax is NOT allowed → 10,00,000 − 75,000 = 9,25,000.
    const s = salary({ grossSalary: 1000000, professionalTax: 2400 });
    expect(salaryIncome(s, NEW_CFG, "new")).toBe(925000);
  });

  it("allows professional tax (s16(iii)) only in the old regime", () => {
    // Same input, old regime: 50,000 std + 2,400 PT → 10,00,000 − 52,400 = 9,47,600.
    const s = salary({ grossSalary: 1000000, professionalTax: 2400 });
    expect(salaryIncome(s, OLD_CFG, "old")).toBe(947600);
  });

  it("subtracts exempt allowances before the standard deduction (old regime)", () => {
    // Gross 10,00,000 − 2,00,000 exempt = 8,00,000; old std 50,000 → 7,50,000.
    const s = salary({ grossSalary: 1000000, exemptAllowances: 200000 });
    expect(salaryIncome(s, OLD_CFG, "old")).toBe(750000);
  });

  it("ignores exempt allowances in the new regime (HRA/LTA withdrawn under §115BAC)", () => {
    // HRA/LTA exemptions are not allowed under the new regime, so the allowances
    // are fully taxable there. Gross 10,00,000, exempt 2,00,000 ignored; only the
    // new std deduction 75,000 applies → 10,00,000 − 75,000 = 9,25,000.
    const s = salary({ grossSalary: 1000000, exemptAllowances: 200000 });
    expect(salaryIncome(s, NEW_CFG, "new")).toBe(925000);
  });

  it("caps the standard deduction at the salary itself (never negative)", () => {
    // Gross 30,000 < 75,000 std cap → std = 30,000 → net salary 0, not negative.
    const s = salary({ grossSalary: 30000 });
    expect(salaryIncome(s, NEW_CFG, "new")).toBe(0);
  });

  it("floors salary at zero when exempt allowances exceed gross (old regime)", () => {
    // Old regime subtracts the exempt allowances: 1,00,000 − 1,50,000 floors the
    // post-exempt salary to 0, then std deduction caps at 0 → net 0, not negative.
    const s = salary({ grossSalary: 100000, exemptAllowances: 150000 });
    expect(salaryIncome(s, OLD_CFG, "old")).toBe(0);
  });
});

describe("housePropertyIncome", () => {
  it("SOP old regime: allows interest as a loss capped at ₹2,00,000", () => {
    const hp: HouseProperty = {
      type: "SOP",
      annualRent: 0,
      municipalTaxes: 0,
      homeLoanInterest: 250000,
    };
    // −min(2,50,000, 2,00,000) = −2,00,000.
    expect(housePropertyIncome(hp, "old")).toBe(-200000);
  });

  it("SOP old regime: below the cap, the full interest is a loss", () => {
    const hp: HouseProperty = {
      type: "SOP",
      annualRent: 0,
      municipalTaxes: 0,
      homeLoanInterest: 150000,
    };
    expect(housePropertyIncome(hp, "old")).toBe(-150000);
  });

  it("SOP new regime: no interest deduction, income is nil", () => {
    const hp: HouseProperty = {
      type: "SOP",
      annualRent: 0,
      municipalTaxes: 0,
      homeLoanInterest: 250000,
    };
    expect(housePropertyIncome(hp, "new")).toBe(0);
  });

  it("LOP: NAV less 30% standard deduction less interest", () => {
    // NAV = 5,00,000 − 50,000 municipal = 4,50,000; 30% std = 1,35,000;
    // − 1,00,000 interest → 4,50,000 − 1,35,000 − 1,00,000 = 2,15,000.
    const hp: HouseProperty = {
      type: "LOP",
      annualRent: 500000,
      municipalTaxes: 50000,
      homeLoanInterest: 100000,
    };
    expect(housePropertyIncome(hp, "old")).toBe(215000);
  });

  it("LOP: interest above net annual value produces a loss (no cap at this stage)", () => {
    // NAV 3,00,000; 30% std 90,000; − 4,00,000 interest → 3,00,000 − 90,000 − 4,00,000 = −1,90,000.
    const hp: HouseProperty = {
      type: "LOP",
      annualRent: 300000,
      municipalTaxes: 0,
      homeLoanInterest: 400000,
    };
    expect(housePropertyIncome(hp, "old")).toBe(-190000);
  });
});

describe("totalHousePropertyIncome", () => {
  it("is zero for no properties", () => {
    expect(totalHousePropertyIncome([], "old")).toBe(0);
  });

  it("caps the aggregate set-off loss at ₹2,00,000", () => {
    // Two SOP properties, each a 1,50,000 interest loss → −3,00,000 aggregate,
    // clamped to the −2,00,000 house-property set-off cap.
    const props: HouseProperty[] = [
      { type: "SOP", annualRent: 0, municipalTaxes: 0, homeLoanInterest: 150000 },
      { type: "SOP", annualRent: 0, municipalTaxes: 0, homeLoanInterest: 150000 },
    ];
    expect(totalHousePropertyIncome(props, "old")).toBe(-200000);
  });

  it("passes a net positive aggregate through unclamped", () => {
    const props: HouseProperty[] = [
      { type: "LOP", annualRent: 500000, municipalTaxes: 50000, homeLoanInterest: 100000 },
    ];
    expect(totalHousePropertyIncome(props, "old")).toBe(215000);
  });
});

describe("businessIncome", () => {
  it("returns a non-presumptive net profit as-is", () => {
    const b: BusinessIncome = { netProfit: 300000, presumptiveIncome: 0, isPresumptive: false };
    expect(businessIncome(b)).toBe(300000);
  });

  it("preserves a non-presumptive loss as a negative figure (not floored)", () => {
    const b: BusinessIncome = { netProfit: -400000, presumptiveIncome: 0, isPresumptive: false };
    expect(businessIncome(b)).toBe(-400000);
  });

  it("uses the presumptive income and floors it at zero (deemed profit can't be negative)", () => {
    const b: BusinessIncome = { netProfit: 0, presumptiveIncome: 500000, isPresumptive: true };
    expect(businessIncome(b)).toBe(500000);
    const negative: BusinessIncome = { netProfit: 0, presumptiveIncome: -100, isPresumptive: true };
    expect(businessIncome(negative)).toBe(0);
  });
});

describe("aggregateNormalIncome — §71 inter-head set-off", () => {
  it("simply sums the heads when business is non-negative", () => {
    expect(aggregateNormalIncome(1000000, 0, 200000, 50000)).toBe(1250000);
  });

  it("sets a business loss off against other-sources income", () => {
    // No salary, other sources 20,00,000 absorbs the whole 4,00,000 loss →
    // 0 + 0 + 20,00,000 − 4,00,000 = 16,00,000.
    expect(aggregateNormalIncome(0, 0, -400000, 2000000)).toBe(1600000);
  });

  it("protects salary from a business loss (loss dropped when no other head absorbs it)", () => {
    // Salary 14,25,000; loss 5,00,000; no non-salary income → nothing absorbs the
    // loss, so it is dropped and salary is untouched.
    expect(aggregateNormalIncome(1425000, 0, -500000, 0)).toBe(1425000);
  });

  it("absorbs a business loss only up to non-salary income; drops the excess", () => {
    // Salary 15,25,000; other 1,00,000; loss 3,00,000. Only 1,00,000 absorbed;
    // 2,00,000 dropped → 15,25,000 + 1,00,000 − 1,00,000 = 15,25,000.
    expect(aggregateNormalIncome(1525000, 0, -300000, 100000)).toBe(1525000);
  });

  it("does not treat a house-property loss as absorptive capacity for a business loss", () => {
    // Salary 10,00,000; HP loss −50,000; business loss −1,00,000; other 30,000.
    // Absorbable = max(0, −50,000) + 30,000 = 30,000; set-off 30,000.
    // Result = 10,00,000 + (−50,000) + 30,000 − 30,000 = 9,50,000.
    expect(aggregateNormalIncome(1000000, -50000, -100000, 30000)).toBe(950000);
  });
});

describe("otherSourcesIncome", () => {
  it("sums savings, FD interest, dividends and other", () => {
    const other: OtherSourcesIncome = {
      savingsInterest: 10000,
      fixedDepositInterest: 20000,
      dividends: 5000,
      other: 3000,
    };
    expect(otherSourcesIncome(other)).toBe(38000);
  });
});
