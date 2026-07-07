import { describe, expect, it } from "vitest";
import { selectForm } from "./selectForm";
import { emptyReturn } from "../model/return";

describe("selectForm", () => {
  it("picks ITR-1 for a simple resident salaried case", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1200000;
    expect(selectForm(r).form).toBe("ITR-1");
  });

  it("picks ITR-1 with small 112A LTCG under the 1.25L cap", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1200000;
    r.capitalGains = [
      { id: "1", section: "112A", gain: 200000, saleDate: "2025-06-01" }, // taxable 75k
    ];
    expect(selectForm(r).form).toBe("ITR-1");
  });

  it("picks ITR-2 for larger capital gains", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1200000;
    r.capitalGains = [
      { id: "1", section: "111A", gain: 300000, saleDate: "2025-06-01" },
    ];
    expect(selectForm(r).form).toBe("ITR-2");
  });

  it("picks ITR-2 when income exceeds 50L", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 6000000;
    expect(selectForm(r).form).toBe("ITR-2");
  });

  it("picks ITR-3 when business income is present", () => {
    const r = emptyReturn("2026-27");
    r.business.netProfit = 800000;
    expect(selectForm(r).form).toBe("ITR-3");
  });

  // --- Issue #9: a business LOSS (and a presumptive declaration) must also route to
  // ITR-3 — previously only a positive net profit did. ---

  it("picks ITR-3 for a business loss (negative net profit)", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1200000;
    r.business.netProfit = -300000;
    const sel = selectForm(r);
    expect(sel.form).toBe("ITR-3");
    expect(sel.reasons).toContain("Has a business/professional loss");
  });

  it("picks ITR-3 for a presumptive business even with nil declared income", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1200000;
    r.business.isPresumptive = true;
    r.business.presumptiveIncome = 0;
    expect(selectForm(r).form).toBe("ITR-3");
  });

  it("keeps ITR-1 when there is no business activity at all", () => {
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 1200000;
    // business left as emptyReturn defaults (netProfit 0, not presumptive)
    expect(selectForm(r).form).toBe("ITR-1");
  });

  // --- Issue #10: the >Rs 50L cap must test TOTAL income across all heads, net of
  // deductions — not just gross salary + other-sources. ---

  it("counts capital gains toward the Rs 50L total-income threshold", () => {
    // Gross salary 40L (under the cap on its own) + a 20L STCG 111A lot.
    // New-regime salary income = 40,00,000 - 75,000 std ded = 39,25,000.
    // 111A gain is fully taxable (no 112A exemption): +20,00,000.
    // Total income = 59,25,000 > 50L. The old gross-salary-only proxy (40L) missed this.
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 4000000;
    r.capitalGains = [
      { id: "1", section: "111A", gain: 2000000, saleDate: "2025-06-01" },
    ];
    const sel = selectForm(r);
    expect(sel.form).toBe("ITR-2");
    expect(sel.reasons).toContain("Total income exceeds Rs 50 lakh");
  });

  it("counts house-property income toward the Rs 50L total-income threshold", () => {
    // Gross salary 40L + a single let-out property with 30L annual rent.
    // LOP income = 30,00,000 NAV - 30% std deduction (9,00,000) = 21,00,000.
    // New-regime salary income = 39,25,000. Total = 60,25,000 > 50L.
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 4000000;
    r.houseProperties = [
      { type: "LOP", annualRent: 3000000, municipalTaxes: 0, homeLoanInterest: 0 },
    ];
    const sel = selectForm(r);
    expect(sel.form).toBe("ITR-2");
    expect(sel.reasons).toContain("Total income exceeds Rs 50 lakh");
  });

  it("uses net total income (not gross): gross salary just over 50L but total under stays ITR-1", () => {
    // Gross salary 50,40,000 exceeds 50L, but taxable total income does not:
    //   new regime: 50,40,000 - 75,000 std ded = 49,65,000 <= 50L.
    //   old regime: 50,40,000 - 50,000 std ded = 49,90,000 <= 50L.
    // Either recommended regime is within the cap, so the simple case stays ITR-1.
    // The old gross-salary proxy (50,40,000) would have wrongly forced ITR-2.
    const r = emptyReturn("2026-27");
    r.salary.grossSalary = 5040000;
    const sel = selectForm(r);
    expect(sel.form).toBe("ITR-1");
    expect(sel.reasons).not.toContain("Total income exceeds Rs 50 lakh");
  });
});
