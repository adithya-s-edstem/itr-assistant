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
  // HRA (§10(13A)) / LTA (§10(5)) exemptions are withdrawn under the new regime
  // (§115BAC), so they are subtracted only in the old regime — matching
  // `salaryIncome` in the engine (and the professional-tax treatment below).
  // Reporting them in the new regime would claim a disallowed exemption and make
  // NetSalary − DeductionUs16 diverge from the engine's `IncomeFromSal`.
  const exemptAllowances = comp.regime === "old" ? ret.salary.exemptAllowances : 0;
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
 *  - `DeductUndChapVIA` is the engine-allowed amount. Every per-section figure is
 *    taken straight from `comp.income.chapterVIABreakdown` — the engine already
 *    caps each section (80C/80CCD1B/80D/80G, the age/residency-dependent 80TTA/
 *    80TTB interest, and the both-regime 80CCD(2)), so the mapper re-derives no
 *    caps and backs nothing out of the total. The parts therefore sum exactly to
 *    the engine's `chapterVIA` total.
 * All ordinary fields are zero in the new regime, which disallows Chapter VI-A;
 * only 80CCD(2) (employer's NPS) survives, since it is allowed under both regimes.
 */
export function mapChapterVIA(ret: TaxReturn, comp: RegimeComputation) {
  const cfg = getConfig(ret.assessmentYear)[comp.regime];
  const d = ret.deductions;
  const allowed = comp.income.chapterVIABreakdown;

  // Resident senior citizens deduct interest under 80TTB; everyone else 80TTA. This
  // only routes the engine's allowed interest amount onto the correct line (and
  // selects which of the raw 80TTA/80TTB claims to echo); the amount itself is the
  // engine's, so it stays consistent with the 80TTA-vs-80TTB choice made there.
  const isResident = ret.personal.residentialStatus !== "NRI";
  const age = ageForFinancialYear(
    ret.personal.dateOfBirth,
    getConfig(ret.assessmentYear).financialYear,
  );
  const seniorAge = cfg.interestDeduction?.s80TTB.minAge ?? Infinity;
  const isSenior = isResident && age !== null && age >= seniorAge;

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
      Section80C: allowed.s80C,
      Section80CCD1B: allowed.s80CCD1B,
      Section80CCDEmployer: allowed.s80CCD2,
      Section80D: allowed.s80D,
      Section80G: allowed.s80G,
      Section80TTA: isSenior ? 0 : allowed.interest,
      Section80TTB: isSenior ? allowed.interest : 0,
      AnyOtherDedn: allowed.other,
      TotalChapVIADeductions: allowed.total,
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
