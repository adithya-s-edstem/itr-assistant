import { describe, expect, it } from "vitest";
import { mapItr2 } from "./itr2";
import { computeReturn } from "../../engine/computeReturn";
import { buildItrExport } from "../export";
import { validateItrJson } from "../validate";
import { emptyReturn, type TaxReturn } from "../../model/return";

/**
 * A resident (AY 2026-27) that falls outside ITR-1: high salary, a let-out house
 * property and capital gains under both 111A and 112A.
 *
 * FY 2025-26 is entirely post-23-Jul-2024, so every lot uses the post-change rate.
 * Hand-verified against config (AY_2026_27) and the engine income heads:
 *  - Let-out HP: NAV = 6,00,000 rent - 20,000 municipal = 5,80,000; 30% standard
 *    deduction = 1,74,000; less 1,00,000 interest -> income 3,06,000.
 *  - STCG 111A: 3,00,000 gain @ 20% (post) = 60,000 tax; fully taxable.
 *  - LTCG 112A: 5,00,000 gain less 1,25,000 exemption = 3,75,000 @ 12.5% = 46,875 tax.
 *  - Taxable capital gains = 3,00,000 + 3,75,000 = 6,75,000; CG tax = 1,06,875.
 */
function itr2Return(): TaxReturn {
  const r = emptyReturn("2026-27");
  r.personal.name = "Ravi Kumar Sharma";
  r.personal.pan = "ABCDE1234F";
  r.personal.dateOfBirth = "1985-06-15";
  r.personal.residentialStatus = "RES";
  r.personal.email = "ravi@example.com";
  r.personal.mobile = "9876543210";
  r.personal.address = "12 MG Road";
  r.salary.grossSalary = 4000000;
  r.houseProperties = [
    { type: "LOP", annualRent: 600000, municipalTaxes: 20000, homeLoanInterest: 100000 },
  ];
  r.capitalGains = [
    { id: "1", section: "111A", gain: 300000, saleDate: "2025-06-01" },
    { id: "2", section: "112A", gain: 500000, saleDate: "2025-08-10" },
  ];
  return r;
}

describe("mapItr2 — top-level shape", () => {
  it("emits an ITR2 form with the schedules ITR-1 cannot hold", () => {
    const r = itr2Return();
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    const form = p.ITR.ITR2;
    expect(form.Form_ITR2.FormName).toBe("ITR2");
    expect(form.Form_ITR2.AssessmentYear).toBe("202627");
    expect(form.PartA_GEN1.PersonalInfo.PAN).toBe("ABCDE1234F");
    expect(form.PartA_GEN1.PersonalInfo.AssesseeName).toEqual({
      FirstName: "Ravi",
      MiddleName: "Kumar",
      SurNameOrOrgName: "Sharma",
    });
    expect(form.ScheduleS).toBeDefined();
    expect(form.ScheduleHP).toBeDefined();
    expect(form.ScheduleCGFor23).toBeDefined();
    expect(form.ScheduleOS).toBeDefined();
    expect(form.ScheduleVIA).toBeDefined();
  });
});

describe("mapItr2 — salary schedule", () => {
  it("does not claim HRA/LTA exemption under the new regime (reconciles with the engine)", () => {
    // HRA/LTA (§10(13A)/§10(5)) are withdrawn under the new regime (§115BAC), so
    // the exempt allowance must not be subtracted in ScheduleS. Gross 40,00,000,
    // exempt 3,00,000 ignored → NetSalary 40,00,000; new-regime std 75,000, no PT
    // → engine salary income 40,00,000 − 75,000 = 39,25,000.
    const r = itr2Return();
    r.salary.exemptAllowances = 300000;
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    const s = p.ITR.ITR2.ScheduleS;
    expect(s.AllwncExemptUs10.TotalAllwncExemptUs10).toBe(0);
    expect(s.NetSalary).toBe(4000000);
    expect(s.DeductionUs16ia).toBe(75000);
    expect(s.ProfessionalTaxUs16iii).toBe(0);
    expect(s.DeductionUnderSection16).toBe(75000);
    // ScheduleS must reconcile with the engine's salary figure (PartB-TI Salaries).
    expect(comp.income.salary).toBe(3925000);
    expect(s.NetSalary - s.DeductionUnderSection16).toBe(comp.income.salary);
  });
});

describe("mapItr2 — house property schedule", () => {
  it("itemises a let-out property and reconciles with the engine head total", () => {
    const r = itr2Return();
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    const hp = p.ITR.ITR2.ScheduleHP;
    expect(hp.PropertyDetails).toHaveLength(1);
    const d = hp.PropertyDetails[0];
    expect(d.ifLetOut).toBe("L");
    expect(d.Rentdetails.AnnualLetableValue).toBe(600000);
    expect(d.Rentdetails.TaxPaidlocalAuth).toBe(20000);
    expect(d.Rentdetails.AnnualValue).toBe(580000);
    expect(d.Rentdetails.StandardDeduction).toBe(174000); // 30% of 5,80,000
    expect(d.Rentdetails.IntOnBorwCap).toBe(100000);
    expect(d.IncomeOfHP).toBe(306000); // 5,80,000 - 1,74,000 - 1,00,000
    expect(hp.TotalIncomeChargeableUnHP).toBe(comp.income.houseProperty);
    expect(hp.TotalIncomeChargeableUnHP).toBe(306000);
  });

  it("emits one PropertyDetails entry per house property", () => {
    const r = itr2Return();
    r.houseProperties = [
      { type: "LOP", annualRent: 600000, municipalTaxes: 20000, homeLoanInterest: 100000 },
      { type: "SOP", annualRent: 0, municipalTaxes: 0, homeLoanInterest: 150000 },
    ];
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    const details = p.ITR.ITR2.ScheduleHP.PropertyDetails;
    expect(details).toHaveLength(2);
    expect(details[1].ifLetOut).toBe("S");
    // SOP interest is not deductible in the new regime -> income 0.
    expect(details[1].IncomeOfHP).toBe(0);
  });
});

describe("mapItr2 — capital gains schedule", () => {
  it("reports per-section tax from the engine breakdown and reconciled totals", () => {
    const r = itr2Return();
    const comp = computeReturn(r).new;
    const cg = comp.capitalGains;
    // Hand-verified breakdown (see itr2Return docstring).
    expect(cg.breakdown.stcg111A).toBe(60000);
    expect(cg.breakdown.ltcg112A).toBe(46875);
    expect(comp.income.capitalGainsTaxable).toBe(675000);
    expect(comp.tax.capitalGainsTax).toBe(106875);

    const p = mapItr2(r, comp) as any;
    const sched = p.ITR.ITR2.ScheduleCGFor23;
    expect(sched.ShortTermCapGainFor23.EquityMFonSTT111A.GrossGain).toBe(300000);
    expect(sched.ShortTermCapGainFor23.EquityMFonSTT111A.TaxOnSTCG).toBe(60000);
    expect(sched.LongTermCapGainFor23.EquityMFonSTT112A.GrossGain).toBe(500000);
    expect(sched.LongTermCapGainFor23.EquityMFonSTT112A.TaxOnLTCG).toBe(46875);
    expect(sched.LongTermCapGainFor23.OtherAssets112.GrossGain).toBe(0);
    expect(sched.TotalTaxableCapGains).toBe(675000);
    expect(sched.TotalTaxOnCapGains).toBe(106875);
    // Every declared lot is echoed for portal completion.
    expect(sched.CapGainEntries).toHaveLength(2);
    expect(sched.CapGainEntries[0]).toEqual({
      Section: "111A",
      Gain: 300000,
      DateOfTransfer: "2025-06-01",
    });
  });
});

describe("mapItr2 — other sources and Part B-TI reconciliation", () => {
  it("maps other-sources income and totals every head into Part B-TI", () => {
    const r = itr2Return();
    r.otherSources.savingsInterest = 12000;
    r.otherSources.fixedDepositInterest = 8000;
    r.otherSources.dividends = 5000;
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    const os = p.ITR.ITR2.ScheduleOS;
    expect(os.IncOthThanOwnRaceHorse.InterestGross).toBe(20000); // 12,000 + 8,000
    expect(os.IncOthThanOwnRaceHorse.DividendGross).toBe(5000);
    expect(os.TotIncFromOS).toBe(comp.income.otherSources);
    expect(os.TotIncFromOS).toBe(25000);

    const ti = p.ITR.ITR2["PartB-TI"];
    expect(ti.Salaries).toBe(comp.income.salary);
    expect(ti.IncomeFromHP).toBe(comp.income.houseProperty);
    expect(ti.CapGain.TotalCapGains).toBe(comp.income.capitalGainsTaxable);
    expect(ti.IncFromOS.TotIncFromOS).toBe(comp.income.otherSources);
    expect(ti.GrossTotalIncome).toBe(
      comp.income.salary +
        comp.income.houseProperty +
        comp.income.otherSources +
        comp.income.capitalGainsTaxable,
    );
    expect(ti.DeductionsUnderScheduleVIA).toBe(comp.income.chapterVIA);
    expect(ti.TotalIncome).toBe(comp.income.totalIncome);
  });
});

describe("mapItr2 — tax computation and taxes paid", () => {
  it("splits normal vs special-rate tax and wires rebate / surcharge / cess", () => {
    const r = itr2Return();
    r.taxesPaid.tdsSalary = 800000;
    r.taxesPaid.tdsOther = 20000;
    r.taxesPaid.advanceTax = 10000;
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    const tti = p.ITR.ITR2.PartB_TTI;
    const tc = tti.ComputationOfTaxLiability;
    expect(tc.TaxPayableOnTI.TaxAtNormalRatesOnAggrInc).toBe(comp.tax.slabTax);
    expect(tc.TaxPayableOnTI.TaxAtSpecialRates).toBe(comp.tax.capitalGainsTax);
    expect(tc.TaxPayableOnTI.TotalTaxOnIncome).toBe(
      comp.tax.slabTax + comp.tax.capitalGainsTax,
    );
    expect(tc.Rebate87A).toBe(comp.tax.rebate87A);
    expect(tc.Surcharge).toBe(comp.tax.surcharge);
    expect(tc.EducationCess).toBe(comp.tax.cess);
    expect(tc.NetTaxLiability).toBe(comp.tax.totalLiability);

    const tp = tti.TaxPaid.TaxesPaid;
    expect(tp.TDS).toBe(820000); // 8,00,000 salary + 20,000 other
    expect(tp.AdvanceTax).toBe(10000);
    expect(tp.TotalTaxesPaid).toBe(comp.taxesPaid);
    expect(tti.TaxPaid.BalTaxPayable).toBe(comp.balancePayable);
    expect(tti.Refund.RefundDue).toBe(comp.refund);
  });
});

describe("mapItr2 — Chapter VI-A schedule (shared with ITR-1)", () => {
  it("itemises old-regime deductions capped to the engine-allowed total", () => {
    const r = itr2Return();
    r.deductions.s80C = 200000; // over the 1,50,000 cap
    r.deductions.s80D = 25000;
    const comp = computeReturn(r).old;
    const via = (mapItr2(r, comp) as any).ITR.ITR2.ScheduleVIA;
    expect(via.DeductUndChapVIA.Section80C).toBe(150000); // capped
    expect(via.DeductUndChapVIA.Section80D).toBe(25000);
    expect(via.DeductUndChapVIA.TotalChapVIADeductions).toBe(comp.income.chapterVIA);
    expect(via.UsrDeductUndChapVIA.Section80C).toBe(200000); // raw claimed
  });
});

describe("buildItrExport — ITR-2 no longer throws", () => {
  it("builds a valid ITR-2 payload for a capital-gains + let-out case", () => {
    const r = itr2Return();
    const res = buildItrExport(r);
    expect(res.selection.form).toBe("ITR-2");
    expect(() => res.json).not.toThrow();
    expect((res.payload as any).ITR.ITR2).toBeDefined();
    expect(res.validation.valid).toBe(true);
    expect(res.validation.errors).toEqual([]);
  });

  it("builds a valid ITR-2 payload for a non-resident", () => {
    const r = emptyReturn("2026-27");
    r.personal.name = "Meera Nair";
    r.personal.pan = "ABCDE1234F";
    r.personal.dateOfBirth = "1990-01-01";
    r.personal.residentialStatus = "NRI";
    r.personal.email = "meera@example.com";
    r.personal.mobile = "9876543210";
    r.salary.grossSalary = 1500000;
    const res = buildItrExport(r);
    expect(res.selection.form).toBe("ITR-2");
    expect(res.payload).toBeDefined();
    expect((res.payload as any).ITR.ITR2.PartA_GEN1.FilingStatus.ResidentialStatus).toBe(
      "NRI",
    );
    expect(res.validation.valid).toBe(true);
  });

  it("still throws a clear pending error for ITR-3 (business income)", () => {
    const r = emptyReturn("2026-27");
    r.personal.pan = "ABCDE1234F";
    r.personal.dateOfBirth = "1985-06-15";
    r.business.netProfit = 900000;
    expect(() => buildItrExport(r)).toThrow(/ITR-3 JSON mapping is not implemented/);
  });
});

describe("mapItr2 — structural check", () => {
  it("flags a dropped required ITR-2 block", () => {
    const r = itr2Return();
    const comp = computeReturn(r).new;
    const p = mapItr2(r, comp) as any;
    delete p.ITR.ITR2.Verification;
    const result = validateItrJson(p);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e: string) => /Verification/.test(e))).toBe(true);
  });
});
