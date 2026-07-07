import { describe, expect, it } from "vite-plus/test";
import { mapItr1 } from "./itr1";
import { computeReturn } from "../../engine/computeReturn";
import { buildItrExport } from "../export";
import { validateItrJson } from "../validate";
import { emptyReturn, type TaxReturn } from "../../model/return";

/** A resident salaried return (AY 2026-27) with old-regime deductions. */
function oldRegimeReturn(): TaxReturn {
  const r = emptyReturn("2026-27");
  r.personal.name = "Ravi Kumar Sharma";
  r.personal.pan = "ABCDE1234F";
  r.personal.dateOfBirth = "1985-06-15"; // age ~40 on 2026-04-01 -> not senior
  r.personal.residentialStatus = "RES";
  r.personal.email = "ravi@example.com";
  r.personal.mobile = "9876543210";
  r.personal.address = "12 MG Road";
  r.salary.grossSalary = 1000000;
  r.salary.professionalTax = 2400;
  r.otherSources.savingsInterest = 15000;
  r.otherSources.fixedDepositInterest = 20000;
  r.deductions.s80C = 200000; // over the 1,50,000 cap
  r.deductions.s80CCD1B = 60000; // over the 50,000 cap
  r.deductions.s80D = 25000;
  r.deductions.s80TTA = 10000;
  r.deductions.s80G = 5000;
  r.deductions.other = 3000;
  return r;
}

describe("mapItr1 — personal info", () => {
  it("splits a full name into First / Middle / Surname", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const name = p.ITR.ITR1.PersonalInfo.AssesseeName;
    expect(name).toEqual({
      FirstName: "Ravi",
      MiddleName: "Kumar",
      SurNameOrOrgName: "Sharma",
    });
  });

  it("puts a single-word name in the (mandatory) surname field", () => {
    const r = oldRegimeReturn();
    r.personal.name = "Meera";
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    expect(p.ITR.ITR1.PersonalInfo.AssesseeName).toEqual({
      FirstName: "",
      MiddleName: "",
      SurNameOrOrgName: "Meera",
    });
  });

  it("maps PAN, DOB, contact and residential status", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const info = p.ITR.ITR1.PersonalInfo;
    expect(info.PAN).toBe("ABCDE1234F");
    expect(info.DOB).toBe("1985-06-15");
    expect(info.Address.EmailAddress).toBe("ravi@example.com");
    expect(info.Address.MobileNo).toBe("9876543210");
    expect(p.ITR.ITR1.FilingStatus.ResidentialStatus).toBe("RES");
  });

  it("maps RNOR to the portal code NOR", () => {
    const r = oldRegimeReturn();
    r.personal.residentialStatus = "RNOR";
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    expect(p.ITR.ITR1.FilingStatus.ResidentialStatus).toBe("NOR");
  });
});

describe("mapItr1 — salary breakup", () => {
  it("reconciles Gross -> NetSalary -> section 16 -> IncomeFromSal", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const id = p.ITR.ITR1.ITR1_IncomeDeductions;
    // AY 2026-27 old-regime standard deduction is 50,000; PT 2,400.
    // NetSalary 10,00,000; s16 = 50,000 + 2,400 = 52,400; IncomeFromSal = 9,47,600.
    expect(id.GrossSalary).toBe(1000000);
    expect(id.NetSalary).toBe(1000000);
    expect(id.DeductionUs16ia).toBe(50000);
    expect(id.ProfessionalTaxUs16iii).toBe(2400);
    expect(id.DeductionUs16).toBe(52400);
    expect(id.IncomeFromSal).toBe(947600);
    // Other sources: 15,000 savings + 20,000 FD = 35,000.
    expect(id.IncomeOthSrc).toBe(35000);
    expect(id.GrossTotIncome).toBe(982600);
    expect(id.NetSalary - id.DeductionUs16).toBe(id.IncomeFromSal);
  });

  it("does not claim HRA/LTA exemption under the new regime (reconciles with the engine)", () => {
    // HRA/LTA (§10(13A)/§10(5)) are withdrawn under the new regime (§115BAC), so
    // the exempt allowance must NOT be subtracted in the exported schedule.
    // Gross 12,00,000, exempt 2,00,000: exempt ignored → NetSalary 12,00,000;
    // new-regime std 75,000, no PT → IncomeFromSal 12,00,000 − 75,000 = 11,25,000.
    const r = oldRegimeReturn();
    r.salary.grossSalary = 1200000;
    r.salary.exemptAllowances = 200000;
    r.salary.professionalTax = 0;
    const comp = computeReturn(r).new;
    const p = mapItr1(r, comp) as any;
    const id = p.ITR.ITR1.ITR1_IncomeDeductions;
    expect(id.AllwncExemptUs10.TotalAllwncExemptUs10).toBe(0);
    expect(id.NetSalary).toBe(1200000);
    expect(id.DeductionUs16ia).toBe(75000);
    expect(id.ProfessionalTaxUs16iii).toBe(0);
    expect(id.DeductionUs16).toBe(75000);
    expect(id.IncomeFromSal).toBe(1125000);
    // The schedule must reconcile with the engine's salary figure — this fails if
    // the mapper subtracts the (disallowed) exemption while the engine does not.
    expect(id.NetSalary - id.DeductionUs16).toBe(id.IncomeFromSal);
  });
});

describe("mapItr1 — Chapter VI-A deduction breakup", () => {
  it("emits capped allowed amounts that sum to the engine total", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    // Engine allowed total: 80C 1,50,000 + 80CCD1B 50,000 + 80TTA 10,000 +
    // 80D 25,000 + 80G 5,000 + other 3,000 = 2,43,000.
    expect(comp.income.chapterVIA).toBe(243000);

    const p = mapItr1(r, comp) as any;
    const d = p.ITR.ITR1.ITR1_IncomeDeductions.DeductUndChapVIA;
    expect(d.Section80C).toBe(150000); // capped from 2,00,000
    expect(d.Section80CCD1B).toBe(50000); // capped from 60,000
    expect(d.Section80D).toBe(25000);
    expect(d.Section80G).toBe(5000);
    expect(d.Section80TTA).toBe(10000); // backed out of the allowed total
    expect(d.Section80TTB).toBe(0); // not a senior citizen
    expect(d.AnyOtherDedn).toBe(3000);
    expect(d.TotalChapVIADeductions).toBe(243000);
    const sum =
      d.Section80C +
      d.Section80CCD1B +
      d.Section80D +
      d.Section80G +
      d.Section80TTA +
      d.Section80TTB +
      d.AnyOtherDedn;
    expect(sum).toBe(d.TotalChapVIADeductions);
  });

  it("emits the raw (uncapped) claimed amounts under UsrDeductUndChapVIA", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const u = p.ITR.ITR1.ITR1_IncomeDeductions.UsrDeductUndChapVIA;
    expect(u.Section80C).toBe(200000); // as claimed, before the cap
    expect(u.Section80CCD1B).toBe(60000);
    // 2,00,000 + 60,000 + 25,000 + 5,000 + 3,000 + 10,000 (80TTA) = 3,03,000.
    expect(u.TotalChapVIADeductions).toBe(303000);
  });

  it("routes interest to 80TTB for a resident senior citizen", () => {
    const r = oldRegimeReturn();
    r.personal.dateOfBirth = "1955-01-01"; // age > 60
    r.deductions.s80TTA = 0;
    r.deductions.s80TTB = 40000; // claim under 80TTB instead
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const d = p.ITR.ITR1.ITR1_IncomeDeductions.DeductUndChapVIA;
    expect(d.Section80TTA).toBe(0);
    // Interest allowed = min(40,000 claim, 50,000 cap, 35,000 interest) = 35,000.
    expect(d.Section80TTB).toBe(35000);
  });

  it("zeroes Chapter VI-A in the new regime", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).new;
    const p = mapItr1(r, comp) as any;
    const id = p.ITR.ITR1.ITR1_IncomeDeductions;
    expect(id.DeductUndChapVIA.TotalChapVIADeductions).toBe(0);
    expect(id.DeductUndChapVIA.Section80C).toBe(0);
    expect(id.UsrDeductUndChapVIA.TotalChapVIADeductions).toBe(0);
    expect(p.ITR.ITR1.FilingStatus.OptingOutOfNewTaxRegime).toBe("N");
  });

  it("itemises capped 80CCD(2) separately and does not fold it into interest (old regime)", () => {
    // Regression: 80CCD(2) is part of the engine's chapterVIA total, so backing the
    // interest line out of that total must first remove 80CCD(2) — otherwise the
    // employer-NPS amount is wrongly attributed to 80TTA/80TTB.
    const r = oldRegimeReturn();
    r.salary.basicSalary = 600000; // old-regime 80CCD(2) cap = 10% x 6L = 60,000
    r.deductions.s80CCD2 = 100000; // claimed above the cap
    const comp = computeReturn(r).old;
    const d = (mapItr1(r, comp) as any).ITR.ITR1.ITR1_IncomeDeductions.DeductUndChapVIA;
    expect(d.Section80CCDEmployer).toBe(60000); // capped at 10% of basic+DA
    expect(d.Section80TTA).toBe(10000); // interest NOT inflated by the 60,000 NPS
    expect(d.Section80TTB).toBe(0);
    const sum =
      d.Section80C +
      d.Section80CCD1B +
      d.Section80CCDEmployer +
      d.Section80D +
      d.Section80G +
      d.Section80TTA +
      d.Section80TTB +
      d.AnyOtherDedn;
    expect(sum).toBe(d.TotalChapVIADeductions);
    expect(d.TotalChapVIADeductions).toBe(comp.income.chapterVIA);
  });

  it("still itemises 80CCD(2) in the new regime (allowed in both regimes)", () => {
    const r = oldRegimeReturn();
    r.salary.basicSalary = 600000; // new-regime 80CCD(2) cap = 14% x 6L = 84,000
    r.deductions.s80CCD2 = 100000;
    const comp = computeReturn(r).new;
    const id = (mapItr1(r, comp) as any).ITR.ITR1.ITR1_IncomeDeductions;
    const d = id.DeductUndChapVIA;
    expect(d.Section80CCDEmployer).toBe(84000);
    expect(d.Section80C).toBe(0); // ordinary Chapter VI-A still disallowed
    expect(d.TotalChapVIADeductions).toBe(comp.income.chapterVIA);
    expect(d.TotalChapVIADeductions).toBe(84000);
  });

  it("itemises over-cap 80D/80G at the engine caps without inflating the interest line (issue #36)", () => {
    // Regression for #36: the allowed per-section 80D/80G lines must come from the
    // engine's capped breakdown, not the raw claims — otherwise the capped
    // difference silently lands on (or is absorbed by) the 80TTA/80TTB interest
    // line and the parts stop summing to the engine total.
    //
    // Non-senior resident. Salary income = 10,00,000 - 50,000 std - 2,400 PT =
    // 9,47,600; other sources = 15,000 savings + 20,000 FD = 35,000; so gross total
    // income (the 80G base) = 9,82,600.
    //   80C     2,00,000 -> capped 1,50,000
    //   80CCD1B   60,000 -> capped   50,000
    //   80D       40,000 -> non-senior cap 25,000
    //   80G     2,00,000 -> min(2,00,000, 10% x 9,82,600 = 98,260) = 98,260
    //   80TTA     10,000 -> min(10,000 claim, 10,000 cap, 15,000 savings) = 10,000
    //   other      3,000 -> passed through
    // Allowed total = 1,50,000 + 50,000 + 25,000 + 98,260 + 10,000 + 3,000 = 3,36,260.
    const r = oldRegimeReturn();
    r.deductions.s80D = 40000; // over the 25,000 non-senior cap
    r.deductions.s80G = 200000; // over the 10%-of-GTI qualifying limit
    const comp = computeReturn(r).old;
    expect(comp.income.chapterVIA).toBe(336260);

    const d = (mapItr1(r, comp) as any).ITR.ITR1.ITR1_IncomeDeductions.DeductUndChapVIA;
    expect(d.Section80C).toBe(150000);
    expect(d.Section80CCD1B).toBe(50000);
    expect(d.Section80D).toBe(25000); // engine cap, not the 40,000 raw claim
    expect(d.Section80G).toBe(98260); // 10% of GTI, not the 2,00,000 raw claim
    expect(d.Section80TTA).toBe(10000); // NOT inflated/absorbing the capped difference
    expect(d.Section80TTB).toBe(0);
    expect(d.AnyOtherDedn).toBe(3000);
    const sum =
      d.Section80C +
      d.Section80CCD1B +
      d.Section80CCDEmployer +
      d.Section80D +
      d.Section80G +
      d.Section80TTA +
      d.Section80TTB +
      d.AnyOtherDedn;
    expect(sum).toBe(d.TotalChapVIADeductions);
    expect(d.TotalChapVIADeductions).toBe(comp.income.chapterVIA);
  });
});

describe("mapItr1 — tax computation and taxes paid", () => {
  it("wires tax-on-total-income, rebate, surcharge, cess and net liability", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const tc = p.ITR.ITR1.ITR1_TaxComputation;
    expect(tc.TotalTaxPayable).toBe(comp.tax.slabTax + comp.tax.capitalGainsTax);
    expect(tc.Rebate87A).toBe(comp.tax.rebate87A);
    expect(tc.Surcharge).toBe(comp.tax.surcharge);
    expect(tc.EducationCess).toBe(comp.tax.cess);
    expect(tc.NetTaxLiability).toBe(comp.tax.totalLiability);
    expect(tc.TaxPayableOnRebate).toBe(
      Math.max(0, comp.tax.slabTax + comp.tax.capitalGainsTax - comp.tax.rebate87A),
    );
  });

  it("summarises taxes paid and emits empty TDS/challan schedules with totals", () => {
    const r = oldRegimeReturn();
    r.taxesPaid.tdsSalary = 40000;
    r.taxesPaid.tdsOther = 5000;
    r.taxesPaid.advanceTax = 10000;
    r.taxesPaid.selfAssessmentTax = 2000;
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const f = p.ITR.ITR1;
    expect(f.TDSonSalaries.TotalTDSonSalaries).toBe(40000);
    expect(f.TDSonSalaries.TDSonSalary).toEqual([]);
    expect(f.TDSonOthThanSals.TotalTDSonOthThanSals).toBe(5000);
    expect(f.TaxPayments.TotalTaxPayments).toBe(12000);
    const tp = f.TaxPaid.TaxesPaid;
    expect(tp.TDS).toBe(45000);
    expect(tp.AdvanceTax).toBe(10000);
    expect(tp.SelfAssessmentTax).toBe(2000);
    expect(tp.TotalTaxesPaid).toBe(comp.taxesPaid);
  });

  it("includes a verification block keyed to the assessee", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    const v = p.ITR.ITR1.Verification;
    expect(v.Declaration.AssesseeVerName).toBe("Ravi Kumar Sharma");
    expect(v.Declaration.AssesseeVerPAN).toBe("ABCDE1234F");
    expect(v.Declaration.Capacity).toBe("S");
  });
});

describe("mapItr1 — passes the structural validity check via buildItrExport", () => {
  it("produces a payload that clears every required ITR-1 block", () => {
    const r = oldRegimeReturn();
    r.salary.grossSalary = 600000; // keep it ITR-1 eligible
    r.deductions.s80C = 100000;
    r.deductions.s80CCD1B = 0;
    const res = buildItrExport(r);
    expect(res.selection.form).toBe("ITR-1");
    expect(res.validation.valid).toBe(true);
    expect(res.validation.errors).toEqual([]);
  });

  it("structuralCheck flags a dropped required block", () => {
    const r = oldRegimeReturn();
    const comp = computeReturn(r).old;
    const p = mapItr1(r, comp) as any;
    delete p.ITR.ITR1.Verification;
    const result = validateItrJson(p);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e: string) => /Verification/.test(e))).toBe(true);
  });
});
