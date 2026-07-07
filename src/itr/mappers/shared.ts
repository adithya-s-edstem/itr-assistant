import type { ResidentialStatus, TaxReturn } from "../../model/return";
import type { RegimeComputation } from "../../engine/computeReturn";
import { getConfig } from "../../config";
import { ageForFinancialYear } from "../../engine/age";

/**
 * Helpers shared by the ITR JSON mappers (ITR-1, ITR-2, …). These blocks — the
 * assessee name split, residential-status codes, the CreationInfo header, the
 * salary breakup, the Chapter VI-A deduction itemisation, the tax lines and the
 * taxes-paid/verification summaries — are identical across forms, so they live
 * here rather than being duplicated per mapper. Each mapper still shapes the
 * form-specific schedule wrappers around these values.
 *
 * IMPORTANT: no tax rates/caps are inlined here — every rate/cap comes from the
 * per-AY config, and every reconciled total comes from the engine computation.
 */

/** ITR residential-status codes. RNOR maps to the portal's "NOR". */
export const RESIDENTIAL_STATUS_CODE: Record<ResidentialStatus, string> = {
  RES: "RES",
  RNOR: "NOR",
  NRI: "NRI",
};

/**
 * Split a single full-name string into the schema's FirstName / MiddleName /
 * SurNameOrOrgName. The surname (last token) is mandatory on the portal, so a
 * one-word name is placed there rather than in FirstName.
 */
export function splitName(full: string): {
  FirstName: string;
  MiddleName: string;
  SurNameOrOrgName: string;
} {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { FirstName: "", MiddleName: "", SurNameOrOrgName: "" };
  if (parts.length === 1) return { FirstName: "", MiddleName: "", SurNameOrOrgName: parts[0] };
  const SurNameOrOrgName = parts[parts.length - 1];
  const FirstName = parts[0];
  const MiddleName = parts.slice(1, -1).join(" ");
  return { FirstName, MiddleName, SurNameOrOrgName };
}

/** The CreationInfo header block, identical across forms. */
export function creationInfo() {
  return {
    SWVersionNo: "1.0",
    SWCreatedBy: "SW_ITR_ASSISTANT",
    JSONCreatedBy: "SW_ITR_ASSISTANT",
    JSONCreationDate: new Date().toISOString().slice(0, 10),
    IntermediaryCity: "NA",
    Digest: "-",
  };
}

/** The PersonalInfo block (name split, PAN, address, DOB). */
export function personalInfo(ret: TaxReturn) {
  return {
    AssesseeName: splitName(ret.personal.name),
    PAN: ret.personal.pan,
    Address: {
      ResidenceNo: ret.personal.address,
      CountryCode: "91",
      EmailAddress: ret.personal.email,
      MobileNo: ret.personal.mobile,
    },
    DOB: ret.personal.dateOfBirth,
  };
}

/** The Verification declaration block, keyed to the assessee. */
export function verification(ret: TaxReturn) {
  return {
    Declaration: {
      AssesseeVerName: ret.personal.name,
      AssesseeVerPAN: ret.personal.pan,
      Capacity: "S", // S = Self.
    },
    Place: "",
    Date: "",
  };
}

/**
 * Salary breakup reconciled with the engine's net figure. Returns the raw
 * numbers so each form can wrap them in its own schedule shape (ITR-1's
 * ITR1_IncomeDeductions vs ITR-2's Schedule S).
 */
export function salaryBreakup(ret: TaxReturn, comp: RegimeComputation) {
  const cfg = getConfig(ret.assessmentYear)[comp.regime];
  const grossSalary = ret.salary.grossSalary;
  const exemptAllowances = ret.salary.exemptAllowances;
  const netSalary = Math.max(0, grossSalary - exemptAllowances);
  const stdDeduction = Math.min(cfg.standardDeduction, netSalary);
  // Professional tax (Section 16(iii)) is allowed only in the old regime.
  const professionalTax = comp.regime === "old" ? ret.salary.professionalTax : 0;
  const deductionUs16 = stdDeduction + professionalTax;
  return {
    grossSalary,
    exemptAllowances,
    netSalary,
    stdDeduction,
    professionalTax,
    deductionUs16,
    incomeFromSalary: comp.income.salary,
  };
}

/**
 * Tax lines derived from the engine computation. `taxOnTotalIncome` is the tax
 * before rebate (slab tax + special-rate capital-gains tax); `taxAfterRebate`
 * nets off the 87A rebate. The engine's rounded `totalLiability` remains
 * authoritative for the net figure.
 */
export function taxLines(comp: RegimeComputation) {
  const tax = comp.tax;
  const taxOnTotalIncome = tax.slabTax + tax.capitalGainsTax;
  const taxAfterRebate = Math.max(0, taxOnTotalIncome - tax.rebate87A);
  return { taxOnTotalIncome, taxAfterRebate };
}

/**
 * The taxes-paid summary shared by every form: the TDS total, advance and
 * self-assessment tax, the aggregate the engine used, and the balance/refund.
 */
export function taxesPaidSummary(ret: TaxReturn, comp: RegimeComputation) {
  const tdsSalary = ret.taxesPaid.tdsSalary;
  const tdsOther = ret.taxesPaid.tdsOther;
  return {
    tdsSalary,
    tdsOther,
    tdsTotal: tdsSalary + tdsOther,
    advanceTax: ret.taxesPaid.advanceTax,
    selfAssessmentTax: ret.taxesPaid.selfAssessmentTax,
    totalTaxesPaid: comp.taxesPaid,
    balancePayable: comp.balancePayable,
    refund: comp.refund,
  };
}

/**
 * The Chapter VI-A deduction breakup (Schedule VIA), identical across ITR-1 and
 * ITR-2.
 *  - `UsrDeductUndChapVIA` mirrors what the taxpayer claimed (uncapped input).
 *  - `DeductUndChapVIA` is the engine-allowed amount, itemised per section so it
 *    sums exactly to the allowed total (`comp.income.chapterVIA`). The interest
 *    component (80TTA/80TTB) is backed out of the allowed total so we never
 *    re-implement the engine's 80TTA-vs-80TTB logic.
 * All ordinary fields are zero in the new regime, which disallows Chapter VI-A;
 * only 80CCD(2) (employer's NPS) survives, since it is allowed under both regimes.
 */
export function mapChapterVIA(ret: TaxReturn, comp: RegimeComputation) {
  const cfg = getConfig(ret.assessmentYear)[comp.regime];
  const d = ret.deductions;

  // Resident senior citizens deduct interest under 80TTB; everyone else 80TTA.
  const isResident = ret.personal.residentialStatus !== "NRI";
  const age = ageForFinancialYear(
    ret.personal.dateOfBirth,
    getConfig(ret.assessmentYear).financialYear,
  );
  const seniorAge = cfg.interestDeduction?.s80TTB.minAge ?? Infinity;
  const isSenior = isResident && age !== null && age >= seniorAge;

  // 80CCD(2) (employer's NPS) is allowed under BOTH regimes, so — unlike the rest
  // of Chapter VI-A — it must be itemised even in the new regime. Mirror the
  // engine's cap (rate x basic+DA, floored, limited to the amount contributed)
  // rather than re-deriving it, so this line reconciles with the engine total.
  const npsCap = Math.floor(Math.max(0, ret.salary.basicSalary) * cfg.s80CCD2Rate);
  const allowed80CCD2 = Math.min(Math.max(0, d.s80CCD2), npsCap);

  // Everything else in Chapter VI-A is old-regime only. Back it out of the engine
  // total *after* removing the both-regime 80CCD(2) piece — in the new regime this
  // is zero, leaving only 80CCD(2) itemised.
  const oldVIA = cfg.allowsChapterVIA
    ? Math.max(0, comp.income.chapterVIA - allowed80CCD2)
    : 0;

  const caps = cfg.chapterVIACaps;
  const allowed80C = oldVIA > 0 ? (caps ? Math.min(d.s80C, caps.s80C) : d.s80C) : 0;
  const allowed80CCD1B =
    oldVIA > 0 ? (caps ? Math.min(d.s80CCD1B, caps.s80CCD1B) : d.s80CCD1B) : 0;
  const allowed80D = oldVIA > 0 ? d.s80D : 0;
  const allowed80G = oldVIA > 0 ? d.s80G : 0;
  const allowedOther = oldVIA > 0 ? d.other : 0;
  // The allowed interest deduction (80TTA/80TTB) is whatever of the old-regime block
  // is not otherwise accounted for by the other (engine-uncapped) components.
  const allowedInterest = Math.max(
    0,
    oldVIA - allowed80C - allowed80CCD1B - allowed80D - allowed80G - allowedOther,
  );

  // Raw claimed amounts. Ordinary Chapter VI-A claims are only meaningful in the
  // old regime (zeroed in the new regime, as before); 80CCD(2) shows in both.
  const rawNps = Math.max(0, d.s80CCD2);
  const usr80C = cfg.allowsChapterVIA ? d.s80C : 0;
  const usr80CCD1B = cfg.allowsChapterVIA ? d.s80CCD1B : 0;
  const usr80D = cfg.allowsChapterVIA ? d.s80D : 0;
  const usr80G = cfg.allowsChapterVIA ? d.s80G : 0;
  const usrOther = cfg.allowsChapterVIA ? d.other : 0;
  const usr80TTA = cfg.allowsChapterVIA && !isSenior ? d.s80TTA : 0;
  const usr80TTB = cfg.allowsChapterVIA && isSenior ? d.s80TTB : 0;
  const usrTotal =
    usr80C + usr80CCD1B + rawNps + usr80D + usr80G + usrOther + usr80TTA + usr80TTB;

  return {
    DeductUndChapVIA: {
      Section80C: allowed80C,
      Section80CCD1B: allowed80CCD1B,
      Section80CCDEmployer: allowed80CCD2,
      Section80D: allowed80D,
      Section80G: allowed80G,
      Section80TTA: isSenior ? 0 : allowedInterest,
      Section80TTB: isSenior ? allowedInterest : 0,
      AnyOtherDedn: allowedOther,
      TotalChapVIADeductions: comp.income.chapterVIA,
    },
    UsrDeductUndChapVIA: {
      Section80C: usr80C,
      Section80CCD1B: usr80CCD1B,
      Section80CCDEmployer: rawNps,
      Section80D: usr80D,
      Section80G: usr80G,
      Section80TTA: usr80TTA,
      Section80TTB: usr80TTB,
      AnyOtherDedn: usrOther,
      TotalChapVIADeductions: usrTotal,
    },
  };
}
