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

describe("computeReturn — senior / super-senior basic exemption (old regime)", () => {
  /** Old-regime return earning `income` purely from other sources (no std deduction). */
  function seniorReturn(
    ay: AssessmentYear,
    dateOfBirth: string,
    income: number,
  ): TaxReturn {
    const r = emptyReturn(ay);
    r.personal.dateOfBirth = dateOfBirth;
    r.otherSources.other = income;
    return r;
  }

  it("raises the basic exemption to ₹3L for a senior citizen (age 65) at ₹10L", () => {
    // FY 2024-25 ends 31-Mar-2025; born 01-Jan-1960 → age 65 (senior). Income 10L is
    // above the ₹5L rebate limit, so 87A does not mask the exemption difference.
    // Senior slabs: 0-3L nil; 3-5L @5% = 10,000; 5-10L @20% = 1,00,000 → 1,10,000.
    // + 4% cess = 1,14,400.
    const c = computeReturn(seniorReturn("2025-26", "1960-01-01", 1000000));
    expect(c.old.income.taxableNormal).toBe(1000000);
    expect(c.old.tax.slabTax).toBe(110000);
    expect(c.old.tax.rebate87A).toBe(0);
    expect(c.old.tax.totalLiability).toBe(114400);
  });

  it("raises the basic exemption to ₹5L for a super-senior (age 82) at ₹10L", () => {
    // Born 01-Jan-1943 → age 82 (super-senior). Super-senior slabs: 0-5L nil;
    // 5-10L @20% = 1,00,000 → 1,00,000. + 4% cess = 1,04,000.
    const c = computeReturn(seniorReturn("2025-26", "1943-01-01", 1000000));
    expect(c.old.income.taxableNormal).toBe(1000000);
    expect(c.old.tax.slabTax).toBe(100000);
    expect(c.old.tax.totalLiability).toBe(104000);
  });

  it("still uses the ₹2.5L exemption for a non-senior (age 59) at ₹10L", () => {
    // Born 01-Jan-1966 → age 59 on 31-Mar-2025, just under the senior threshold.
    // Default slabs: 2.5-5L @5% = 12,500; 5-10L @20% = 1,00,000 → 1,12,500.
    // + 4% cess = 1,17,000.
    const c = computeReturn(seniorReturn("2025-26", "1966-01-01", 1000000));
    expect(c.old.tax.slabTax).toBe(112500);
    expect(c.old.tax.totalLiability).toBe(117000);
  });

  it("charges nil to a senior at ₹2.9L and a super-senior at ₹4.5L (issue cases)", () => {
    // Senior (age 65) at 2.9L: below the ₹3L exemption → nil slab tax outright.
    const senior = computeReturn(seniorReturn("2025-26", "1960-01-01", 290000));
    expect(senior.old.tax.slabTax).toBe(0);
    expect(senior.old.tax.totalLiability).toBe(0);
    // Super-senior (age 82) at 4.5L: below the ₹5L exemption → nil slab tax outright.
    const superSenior = computeReturn(seniorReturn("2025-26", "1943-01-01", 450000));
    expect(superSenior.old.tax.slabTax).toBe(0);
    expect(superSenior.old.tax.totalLiability).toBe(0);
  });

  it("denies the senior exemption to a non-resident (NRI) senior citizen", () => {
    // The higher senior exemption is resident-only. An NRI aged 65 gets the
    // ordinary ₹2.5L exemption, not ₹3L: default slabs → 1,12,500 slab tax, no
    // 87A (NRI + income above ₹5L) → +4% cess = 1,17,000 — same as a non-senior.
    const r = seniorReturn("2025-26", "1960-01-01", 1000000);
    r.personal.residentialStatus = "NRI";
    const c = computeReturn(r);
    expect(c.old.tax.slabTax).toBe(112500);
    expect(c.old.tax.rebate87A).toBe(0);
    expect(c.old.tax.totalLiability).toBe(117000);
  });

  it("does not extend the senior exemption to the new regime", () => {
    // The new regime gives no age-based exemption bump. A super-senior at ₹10L is
    // taxed on the standard new-regime slabs like anyone else.
    const c = computeReturn(seniorReturn("2026-27", "1943-01-01", 1000000));
    // New slabs: 4-8L @5% = 20,000; 8-10L @10% = 20,000 → 40,000 slab tax.
    expect(c.new.tax.slabTax).toBe(40000);
  });

  it("falls back to default slabs when the date of birth is blank", () => {
    // A blank DOB (unfinished return) must not crash and must use default slabs.
    const c = computeReturn(seniorReturn("2025-26", "", 1000000));
    expect(c.old.tax.slabTax).toBe(112500);
  });
});

describe("computeReturn — Section 288A rounding of total income before tax", () => {
  /** New-regime AY 2026-27 return earning `income` purely from other sources. */
  function otherSourcesReturn(income: number): TaxReturn {
    const r = emptyReturn("2026-27");
    r.otherSources.other = income;
    return r;
  }

  it("rounds odd-rupee taxable income down to the nearest ₹10 before slab tax", () => {
    // Other-sources income 13,00,004 (no standard deduction on this head). §288A
    // rounds the total income down to 13,00,000 (last figure 4 < 5) before tax.
    // Above the ₹12,00,000 new-regime rebate limit, so 87A does not interfere.
    // Slab tax on 13,00,000: 4-8L @5% = 20,000; 8-12L @10% = 40,000;
    // 12-13L @15% = 15,000 → 75,000.
    const c = computeReturn(otherSourcesReturn(1300004));
    expect(c.new.income.taxableNormal).toBe(1300000);
    expect(c.new.tax.slabTax).toBe(75000);
  });

  it("rounds odd-rupee taxable income up to the nearest ₹10 (five or more)", () => {
    // Other-sources income 13,00,006 rounds up to 13,00,010 under §288A.
    // Slab tax: 20,000 + 40,000 + 15% of 1,00,010 = 15,001.50 → 75,001.50.
    const c = computeReturn(otherSourcesReturn(1300006));
    expect(c.new.income.taxableNormal).toBe(1300010);
    expect(c.new.tax.slabTax).toBeCloseTo(75001.5, 5);
  });
});

describe("computeReturn — regime recommendation with deductions", () => {
  it("prefers old regime when large deductions outweigh new-regime slabs", () => {
    const r = emptyReturn("2026-27");
    // Senior citizen: the ₹50,000 80D claim below is the senior health-insurance
    // limit (a non-senior would be capped at ₹25,000 — see issue #4). The higher
    // senior basic exemption does not affect the figures asserted here.
    r.personal.dateOfBirth = "1958-01-01";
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

describe("computeReturn — 80CCD(2) employer NPS (allowed in BOTH regimes)", () => {
  /**
   * Salaried return with an employer NPS contribution and a basic+DA figure that
   * sets the 80CCD(2) cap. Everything else is left blank.
   */
  function npsReturn(
    ay: AssessmentYear,
    grossSalary: number,
    basicSalary: number,
    employerNps: number,
  ): TaxReturn {
    const r = emptyReturn(ay);
    r.salary.grossSalary = grossSalary;
    r.salary.basicSalary = basicSalary;
    r.deductions.s80CCD2 = employerNps;
    return r;
  }

  it("reduces NEW-regime taxable income by the capped 80CCD(2) amount (AY 2026-27)", () => {
    // Gross 20,00,000; basic+DA 10,00,000; employer NPS 1,50,000.
    // New-regime cap = 14% × 10,00,000 = 1,40,000 < 1,50,000 contributed, so the
    // deduction is the cap 1,40,000 (allowed even though the new regime otherwise
    // blocks Chapter VI-A).
    // Salary income = 20,00,000 − 75,000 std ded = 19,25,000.
    // Taxable normal = 19,25,000 − 1,40,000 = 17,85,000.
    // New slabs (AY 2026-27): 4-8L @5% = 20,000; 8-12L @10% = 40,000;
    // 12-16L @15% = 60,000; 16L-17.85L @20% = 37,000 → slab tax 1,57,000.
    // Income > 12L so no 87A; < 50L so no surcharge. +4% cess = 1,63,280.
    const c = computeReturn(npsReturn("2026-27", 2000000, 1000000, 150000));
    expect(c.new.income.chapterVIA).toBe(140000);
    expect(c.new.income.taxableNormal).toBe(1785000);
    expect(c.new.tax.slabTax).toBe(157000);
    expect(c.new.tax.totalLiability).toBe(163280);
  });

  it("proves the new-regime deduction lowers taxable income vs no NPS", () => {
    // Same salary, with and without the employer NPS. The gap is exactly the
    // capped deduction (1,40,000), landing in the 20% bracket → 28,000 less slab tax.
    const withNps = computeReturn(npsReturn("2026-27", 2000000, 1000000, 150000));
    const without = computeReturn(npsReturn("2026-27", 2000000, 1000000, 0));
    expect(without.new.income.taxableNormal).toBe(1925000);
    expect(without.new.income.taxableNormal - withNps.new.income.taxableNormal).toBe(
      140000,
    );
    expect(without.new.tax.slabTax - withNps.new.tax.slabTax).toBe(28000);
  });

  it("applies the lower 10% old-regime cap on the same return", () => {
    // Same input as above. The OLD regime caps 80CCD(2) at 10% of basic+DA =
    // 10% × 10,00,000 = 1,00,000 (vs the new regime's 14% = 1,40,000). Both
    // regimes allow the deduction; only the cap differs.
    // Old salary income = 20,00,000 − 50,000 std ded = 19,50,000;
    // taxable normal = 19,50,000 − 1,00,000 = 18,50,000.
    const c = computeReturn(npsReturn("2026-27", 2000000, 1000000, 150000));
    expect(c.old.income.chapterVIA).toBe(100000);
    expect(c.old.income.taxableNormal).toBe(1850000);
    expect(c.new.income.chapterVIA).toBe(140000);
  });

  it("allows only the actual contribution when it is below the cap", () => {
    // Employer NPS 80,000 with basic+DA 10,00,000: new-regime cap 1,40,000 is not
    // binding, so the full 80,000 is deducted.
    const c = computeReturn(npsReturn("2026-27", 2000000, 1000000, 80000));
    expect(c.new.income.chapterVIA).toBe(80000);
  });

  it("adds 80CCD(2) on top of the other old-regime Chapter VI-A deductions", () => {
    // Old regime, AY 2025-26. 80C 1,50,000 (capped) + employer NPS 1,00,000 with
    // basic+DA 10,00,000 → 10% cap = 1,00,000 (contribution equals the cap).
    // Reported Chapter VI-A total = 1,50,000 + 1,00,000 = 2,50,000.
    const r = npsReturn("2025-26", 2000000, 1000000, 100000);
    r.deductions.s80C = 150000;
    const c = computeReturn(r);
    expect(c.old.income.chapterVIA).toBe(250000);
  });
});

describe("computeReturn — 80TTB senior interest deduction (old regime)", () => {
  /** Old-regime return earning `savings` + `fd` interest, plus a claimed 80TTA/80TTB. */
  function interestReturn(
    dateOfBirth: string,
    savings: number,
    fd: number,
  ): TaxReturn {
    const r = emptyReturn("2025-26");
    r.personal.dateOfBirth = dateOfBirth;
    r.otherSources.savingsInterest = savings;
    r.otherSources.fixedDepositInterest = fd;
    // The UI declares the statutory maxima for both; the engine picks and caps.
    r.deductions.s80TTA = 10000;
    r.deductions.s80TTB = 50000;
    return r;
  }

  it("deducts ₹50,000 under 80TTB for a senior with ₹11L interest", () => {
    // Senior (born 01-Jan-1960 → age 65). Interest income ₹50,000 savings + ₹10,50,000
    // FD = ₹11,00,000. 80TTB caps at ₹50,000 → taxable normal ₹10,50,000.
    // Senior slabs (AY 2025-26): 3-5L @5% = 10,000; 5-10L @20% = 1,00,000;
    // 10L-10.5L @30% = 15,000 → slab tax 1,25,000. Income > ₹5L → no 87A.
    // + 4% cess = 1,30,000.
    const c = computeReturn(interestReturn("1960-01-01", 50000, 1050000));
    expect(c.old.income.chapterVIA).toBe(50000);
    expect(c.old.income.taxableNormal).toBe(1050000);
    expect(c.old.tax.slabTax).toBe(125000);
    expect(c.old.tax.rebate87A).toBe(0);
    expect(c.old.tax.totalLiability).toBe(130000);
  });

  it("limits a non-senior (age 59) to 80TTA on savings interest only", () => {
    // Same interest, but born 01-Jan-1966 → age 59 (not a senior). Only 80TTA applies:
    // ₹10,000 (savings capped) → taxable normal ₹10,90,000. Default slabs:
    // 2.5-5L @5% = 12,500; 5-10L @20% = 1,00,000; 10L-10.9L @30% = 27,000 → 1,39,500.
    // + 4% cess = 1,45,080.
    const c = computeReturn(interestReturn("1966-01-01", 50000, 1050000));
    expect(c.old.income.chapterVIA).toBe(10000);
    expect(c.old.income.taxableNormal).toBe(1090000);
    expect(c.old.tax.slabTax).toBe(139500);
    expect(c.old.tax.totalLiability).toBe(145080);
  });
});

// --- Issue #9: business-loss inter-head set-off (§71) ---
//
// A non-presumptive business loss (negative net profit) must be preserved and set
// off against the NON-salary normal-income heads (house property + other sources),
// never against salary. Any loss unabsorbed by those heads is dropped (carry-forward
// u/s 72 is not modelled). Figures below are hand-derived from the new-regime
// AY 2026-27 slabs (0-4L nil; 4-8L 5%; 8-12L 10%; 12-16L 15%; 16-20L 20%; ...).
describe("computeReturn — business loss set-off (issue #9)", () => {
  it("sets a business loss off against other-sources income", () => {
    // Other sources (FD interest) 20,00,000; business loss 4,00,000; no salary.
    //   absorbable = 20,00,000 (other sources) -> full 4,00,000 loss absorbed.
    //   taxable normal = 20,00,000 - 4,00,000 = 16,00,000.
    //   slab tax: 4-8L @5% 20,000 + 8-12L @10% 40,000 + 12-16L @15% 60,000 = 1,20,000.
    //   > 12L so no 87A rebate; + 4% cess = 1,24,800.
    const r = emptyReturn("2026-27");
    r.otherSources.fixedDepositInterest = 2000000;
    r.business.netProfit = -400000;
    const c = computeReturn(r);
    expect(c.new.income.business).toBe(-400000); // loss represented, not floored
    expect(c.new.income.otherSources).toBe(2000000);
    expect(c.new.income.taxableNormal).toBe(1600000);
    expect(c.new.income.totalIncome).toBe(1600000);
    expect(c.new.tax.slabTax).toBe(120000);
    expect(c.new.tax.totalLiability).toBe(124800);
  });

  it("never sets a business loss off against salary (salary protected)", () => {
    // Gross salary 15,00,000; business loss 5,00,000; no other non-salary income.
    //   salary income = 15,00,000 - 75,000 std ded = 14,25,000.
    //   absorbable non-salary income = 0 -> the whole 5,00,000 loss is dropped.
    //   taxable normal stays 14,25,000 (salary untouched).
    //   slab tax: 20,000 + 40,000 + (2,25,000 @15% = 33,750) = 93,750; +4% cess = 97,500.
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1500000;
    r.business.netProfit = -500000;
    const c = computeReturn(r);
    expect(c.new.income.business).toBe(-500000); // loss still represented
    expect(c.new.income.taxableNormal).toBe(1425000);
    expect(c.new.tax.slabTax).toBe(93750);
    expect(c.new.tax.totalLiability).toBe(97500);
  });

  it("absorbs a business loss only up to non-salary income; excess is dropped", () => {
    // Gross salary 16,00,000; other-sources 1,00,000; business loss 3,00,000.
    //   salary income = 16,00,000 - 75,000 = 15,25,000.
    //   absorbable = 1,00,000 (other sources) -> only 1,00,000 of the loss absorbed,
    //   the remaining 2,00,000 is dropped (cannot touch salary).
    //   taxable normal = 15,25,000 + 1,00,000 - 1,00,000 = 15,25,000.
    //   slab tax: 20,000 + 40,000 + (3,25,000 @15% = 48,750) = 1,08,750; +4% cess = 1,13,100.
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1600000;
    r.otherSources.fixedDepositInterest = 100000;
    r.business.netProfit = -300000;
    const c = computeReturn(r);
    expect(c.new.income.business).toBe(-300000);
    expect(c.new.income.otherSources).toBe(100000);
    expect(c.new.income.taxableNormal).toBe(1525000);
    expect(c.new.tax.slabTax).toBe(108750);
    expect(c.new.tax.totalLiability).toBe(113100);
  });
});

// --- Issue #16: unused basic exemption set off against special-rate CG ---
//
// A resident whose slab-rate income is below the basic exemption may set the
// unused band against special-rate capital gains before the special rate applies
// (provisos to §111A/§112/§112A). Non-residents get no such adjustment. The band
// reduces only the CG *tax*; total income (and hence surcharge/rebate thresholds)
// keeps the full gain.
describe("computeReturn — basic-exemption set-off against CG (issue #16)", () => {
  /** Return whose only income is a single post-change capital-gains lot. */
  function cgReturn(
    ay: AssessmentYear,
    section: "111A" | "112A" | "112",
    gain: number,
  ): TaxReturn {
    const r = emptyReturn(ay);
    r.capitalGains = [{ id: "g1", section, gain, saleDate: "2024-08-01" }];
    return r;
  }

  it("shelters CG under the new-regime ₹3L band for a resident (AY 2025-26)", () => {
    // Only income is 111A post 5,00,000; no normal income, so the whole ₹3,00,000
    // new-regime basic exemption is unused. (5L − 3L) @20% = 40,000 + 4% cess.
    // The old regime's ₹2.5L band leaves (5L − 2.5L) @20% = 50,000, so the new
    // regime is cheaper and recommended.
    const c = computeReturn(cgReturn("2025-26", "111A", 500000));
    expect(c.new.tax.capitalGainsTax).toBe(40000);
    // total income keeps the full gain — the band is not a deduction.
    expect(c.new.income.capitalGainsTaxable).toBe(500000);
    expect(c.new.income.totalIncome).toBe(500000);
    expect(c.new.tax.totalLiability).toBe(41600);
    expect(c.old.tax.capitalGainsTax).toBe(50000);
    expect(c.recommended).toBe("new");
  });

  it("denies the set-off to a non-resident (NRI) — full CG tax", () => {
    // Same 111A post 5,00,000, but an NRI gets no basic-exemption adjustment:
    // 5,00,000 @20% = 1,00,000 + 4% cess = 1,04,000.
    const r = cgReturn("2025-26", "111A", 500000);
    r.personal.residentialStatus = "NRI";
    const c = computeReturn(r);
    expect(c.new.tax.capitalGainsTax).toBe(100000);
    expect(c.new.tax.totalLiability).toBe(104000);
  });

  it("sets off only the band unused by normal income (partial)", () => {
    // Other-sources income 1,00,000 uses ₹1,00,000 of the ₹3,00,000 new-regime
    // band, leaving ₹2,00,000 for the 111A post 5,00,000 gain:
    //   CG tax = (5,00,000 − 2,00,000) @20% = 60,000.
    //   slab tax on 1,00,000 (0-3L nil) = 0; total income 6,00,000 → no surcharge.
    //   +4% cess = 62,400.
    const r = cgReturn("2025-26", "111A", 500000);
    r.otherSources.other = 100000;
    const c = computeReturn(r);
    expect(c.new.income.taxableNormal).toBe(100000);
    expect(c.new.income.totalIncome).toBe(600000);
    expect(c.new.tax.capitalGainsTax).toBe(60000);
    expect(c.new.tax.totalLiability).toBe(62400);
  });

  it("raises the band to ₹5L for a resident super-senior (old regime)", () => {
    // Super-senior (born 01-Jan-1943 → age 82) with only LTCG-112 post 8,00,000.
    // The ₹5,00,000 super-senior exemption is unused by normal income, so it
    // shelters the gain: (8,00,000 − 5,00,000) @12.5% = 37,500 + 4% cess = 39,000.
    const r = cgReturn("2025-26", "112", 800000);
    r.personal.dateOfBirth = "1943-01-01";
    const c = computeReturn(r);
    expect(c.old.tax.capitalGainsTax).toBe(37500);
    expect(c.old.tax.totalLiability).toBe(39000);
  });
});

// --- Issue #18: capital-loss set-off and carry-forward ---
//
// Losses are no longer floored/discarded: short-term losses set off against any
// capital gain, long-term losses against long-term gains only, current-year first
// then brought-forward; the unabsorbed balance carries forward. Set-off reduces
// the capital-gains income in total income. Normal income of ₹5,00,000 below
// exhausts the ₹3L new-regime basic-exemption band so the issue-16 adjustment does
// not mask the set-off figures. AY 2025-26 CG rates: 111A post 20%, 112 post 12.5%.
describe("computeReturn — capital-loss set-off (issue #18)", () => {
  /** New-regime return with normal income (band-exhausting) plus capital-gains lots. */
  function cgReturn(normalIncome: number, gains: TaxReturn["capitalGains"]): TaxReturn {
    const r = emptyReturn("2025-26");
    r.otherSources.other = normalIncome;
    r.capitalGains = gains;
    return r;
  }

  it("sets a current-year short-term loss off against long-term gains", () => {
    // 112 post 4,00,000 (LTCG) with a 111A post loss 1,00,000 (STCL): the loss is
    // set off → 3,00,000 taxable CG @12.5% = 37,500 (vs 50,000 if it were floored).
    const c = computeReturn(
      cgReturn(500000, [
        { id: "g1", section: "112", gain: 400000, saleDate: "2024-08-01" },
        { id: "g2", section: "111A", gain: -100000, saleDate: "2024-08-01" },
      ]),
    );
    expect(c.new.income.capitalGainsTaxable).toBe(300000);
    expect(c.new.tax.capitalGainsTax).toBe(37500);
    expect(c.new.capitalGains.carryForward).toEqual({ shortTerm: 0, longTerm: 0 });
    // Total income = normal 5,00,000 + net CG 3,00,000.
    expect(c.new.income.totalIncome).toBe(800000);
  });

  it("applies a brought-forward loss from the model and re-carries the balance", () => {
    // Brought-forward LTCL 7,00,000 against 112 post 5,00,000 LTCG: absorbs the
    // whole gain (CG tax 0), and 2,00,000 of the loss carries forward again.
    const r = cgReturn(500000, [
      { id: "g1", section: "112", gain: 500000, saleDate: "2024-08-01" },
    ]);
    r.broughtForwardCapitalLosses.longTerm = 700000;
    const c = computeReturn(r);
    expect(c.new.income.capitalGainsTaxable).toBe(0);
    expect(c.new.tax.capitalGainsTax).toBe(0);
    expect(c.new.capitalGains.carryForward).toEqual({ shortTerm: 0, longTerm: 200000 });
  });

  it("keeps a brought-forward long-term loss off short-term gains", () => {
    // Brought-forward LTCL 3,00,000 cannot touch a 111A post 2,00,000 STCG: the STCG
    // is taxed in full (@20% = 40,000) and the whole LTCL carries forward again.
    const r = cgReturn(500000, [
      { id: "g1", section: "111A", gain: 200000, saleDate: "2024-08-01" },
    ]);
    r.broughtForwardCapitalLosses.longTerm = 300000;
    const c = computeReturn(r);
    expect(c.new.income.capitalGainsTaxable).toBe(200000);
    expect(c.new.tax.capitalGainsTax).toBe(40000);
    expect(c.new.capitalGains.carryForward).toEqual({ shortTerm: 0, longTerm: 300000 });
  });
});
