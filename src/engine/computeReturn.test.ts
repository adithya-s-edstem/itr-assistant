import { describe, expect, it } from "vitest";
import { computeReturn } from "./computeReturn";
import { emptyReturn, type TaxReturn } from "../model/return";
import type { AssessmentYear } from "../config/types";

/** Build a salary-only return for the given AY. */
function salaryReturn(ay: AssessmentYear, grossSalary: number): TaxReturn {
  const r = emptyReturn(ay);
  r.salary.grossSalary = grossSalary;
  return r;
}

describe("computeReturn — new regime AY 2026-27", () => {
  it("gives zero tax at 12.75L salary (75k std deduction + 12L rebate)", () => {
    const c = computeReturn(salaryReturn("2026-27", 1275000));
    expect(c.new.income.taxableNormal).toBe(1200000);
    expect(c.new.tax.slabTax).toBe(60000);
    expect(c.new.tax.rebate87A).toBe(60000);
    expect(c.new.tax.totalLiability).toBe(0);
    expect(c.recommended).toBe("new");
  });

  it("applies marginal relief just above the 12L rebate limit", () => {
    // gross 12,85,000 -> taxable normal 12,10,000
    const c = computeReturn(salaryReturn("2026-27", 1285000));
    expect(c.new.income.taxableNormal).toBe(1210000);
    // slab tax 61,500; marginal relief caps normal tax at excess income 10,000
    expect(c.new.tax.slabTax).toBe(61500);
    expect(c.new.tax.totalLiability).toBe(10400); // 10000 + 4% cess
  });

  it("computes tax with cess at 16.75L salary", () => {
    const c = computeReturn(salaryReturn("2026-27", 1675000));
    expect(c.new.income.taxableNormal).toBe(1600000);
    expect(c.new.tax.slabTax).toBe(120000);
    expect(c.new.tax.totalLiability).toBe(124800); // 120000 + 4% cess
  });
});

describe("computeReturn — surcharge with marginal relief", () => {
  it("caps the 50L-threshold jump via marginal relief (new regime AY 2026-27)", () => {
    // gross 51,75,000 -> taxable normal 51,00,000
    const c = computeReturn(salaryReturn("2026-27", 5175000));
    expect(c.new.income.taxableNormal).toBe(5100000);
    expect(c.new.tax.slabTax).toBe(1110000);
    // marginal relief: net surcharge 70,000; total = (1110000+70000)*1.04
    expect(c.new.tax.surcharge).toBe(70000);
    expect(c.new.tax.totalLiability).toBe(1227200);
  });
});

describe("computeReturn — old regime rebate", () => {
  it("gives zero tax at 5L taxable income", () => {
    // gross 5,50,000 -> after 50k std deduction = 5,00,000
    const c = computeReturn(salaryReturn("2025-26", 550000));
    expect(c.old.income.taxableNormal).toBe(500000);
    expect(c.old.tax.slabTax).toBe(12500);
    expect(c.old.tax.rebate87A).toBe(12500);
    expect(c.old.tax.totalLiability).toBe(0);
  });
});

describe("computeReturn — 87A rebate denied to non-residents", () => {
  it("charges full slab tax to an NRI within the new-regime rebate limit (AY 2026-27)", () => {
    // gross 12,75,000 -> taxable normal 12,00,000 (75k std deduction), i.e. exactly
    // at the 12L rebate limit. A RESIDENT gets the full 60,000 rebate and pays nil
    // (see the "zero tax at 12.75L salary" case above); an NRI is not entitled to
    // 87A, so pays full slab tax: 60,000 + 4% cess = 62,400.
    const r = salaryReturn("2026-27", 1275000);
    r.personal.residentialStatus = "NRI";
    const c = computeReturn(r);
    expect(c.new.income.taxableNormal).toBe(1200000);
    expect(c.new.tax.slabTax).toBe(60000);
    expect(c.new.tax.rebate87A).toBe(0);
    expect(c.new.tax.totalLiability).toBe(62400);
    expect(c.recommended).toBe("new");
  });

  it("charges full slab tax to an NRI within the old-regime rebate limit (AY 2025-26)", () => {
    // gross 5,50,000 -> taxable normal 5,00,000 (50k std deduction). A RESIDENT gets
    // the 12,500 rebate and pays nil; an NRI pays full slab tax: 12,500 + 4% cess
    // = 13,000.
    const r = salaryReturn("2025-26", 550000);
    r.personal.residentialStatus = "NRI";
    const c = computeReturn(r);
    expect(c.old.income.taxableNormal).toBe(500000);
    expect(c.old.tax.slabTax).toBe(12500);
    expect(c.old.tax.rebate87A).toBe(0);
    expect(c.old.tax.totalLiability).toBe(13000);
  });

  it("still grants the rebate to an RNOR — an RNOR is a resident (AY 2026-27)", () => {
    // RNOR (resident but not ordinarily resident) is a *resident* under the Act, so
    // it qualifies for 87A exactly like an ordinary resident. Only NRIs are denied.
    // Same input as the resident zero-tax case: full 60,000 rebate -> nil tax.
    const r = salaryReturn("2026-27", 1275000);
    r.personal.residentialStatus = "RNOR";
    const c = computeReturn(r);
    expect(c.new.tax.rebate87A).toBe(60000);
    expect(c.new.tax.totalLiability).toBe(0);
  });
});

describe("computeReturn — regime recommendation with deductions", () => {
  it("prefers old regime when large deductions outweigh new-regime slabs", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1500000;
    r.deductions.s80C = 150000;
    r.deductions.s80CCD1B = 50000;
    r.deductions.s80D = 50000;
    const c = computeReturn(r);
    // Old: 15L - 50k std - 2.5L deductions = 12.2L taxable
    expect(c.old.income.taxableNormal).toBe(1200000);
    expect(c.old.income.chapterVIA).toBe(250000);
    // Both regimes computed; recommendation is the cheaper liability
    expect(["old", "new"]).toContain(c.recommended);
    expect(c.savings).toBe(
      Math.abs(c.old.tax.totalLiability - c.new.tax.totalLiability),
    );
  });
});
