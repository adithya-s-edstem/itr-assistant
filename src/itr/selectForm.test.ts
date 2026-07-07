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
});
