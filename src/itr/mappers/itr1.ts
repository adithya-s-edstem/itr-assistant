import type { AssessmentYear } from "../../config/types";
import type { ResidentialStatus, TaxReturn } from "../../model/return";
import type { RegimeComputation } from "../../engine/computeReturn";
import { getConfig } from "../../config";
import { ageForFinancialYear } from "../../engine/age";

/**
 * Map a computed return into an ITR-1 (Sahaj) JSON structure.
 *
 * The key names and nesting below follow the shape of the Income Tax Department's
 * ITR-1 JSON schema (Form_ITR1 / PersonalInfo / ITR1_IncomeDeductions /
 * ITR1_TaxComputation / TaxPaid / Verification).
 *
 * IMPORTANT: the official schema is large and revised yearly. Before uploading,
 * reconcile this output against the current schema downloaded from incometax.gov.in
 * and validate with `validateItrJson`. Fields the app's data model does not capture
 * (deductor-wise TDS/challan detail, bank-account numbers) are emitted as empty
 * schedules with correct totals so the structure is complete but must be filled on
 * the portal before filing.
 */

/**
 * Per-AY ITR-1 schema/form version strings. These identify which revision of the
 * official schema the file targets and MUST be reconciled against the schema you
 * download from incometax.gov.in for the assessment year — they are not tax data,
 * so they live here rather than in the rate config. Kept as documented placeholders
 * until the real schema is bundled (see issue #7 / validate.ts).
 */
const ITR1_SCHEMA_VERSION: Record<AssessmentYear, { schemaVer: string; formVer: string }> = {
  "2025-26": { schemaVer: "Ver1.0", formVer: "Ver1.0" },
  "2026-27": { schemaVer: "Ver1.0", formVer: "Ver1.0" },
};

/** ITR residential-status codes. RNOR maps to the portal's "NOR". */
const RESIDENTIAL_STATUS_CODE: Record<ResidentialStatus, string> = {
  RES: "RES",
  RNOR: "NOR",
  NRI: "NRI",
};

/**
 * Split a single full-name string into the schema's FirstName / MiddleName /
 * SurNameOrOrgName. The surname (last token) is mandatory on the portal, so a
 * one-word name is placed there rather than in FirstName.
 */
function splitName(full: string): {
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

/**
 * The Chapter VI-A deduction breakup.
 *  - `UsrDeductUndChapVIA` mirrors what the taxpayer claimed (uncapped input).
 *  - `DeductUndChapVIA` is the engine-allowed amount, itemised per section so it
 *    sums exactly to the allowed total (`comp.income.chapterVIA`). The interest
 *    component (80TTA/80TTB) is backed out of the allowed total so we never
 *    re-implement the engine's 80TTA-vs-80TTB logic.
 * All fields are zero in the new regime, which disallows Chapter VI-A.
 */
function mapDeductions(ret: TaxReturn, comp: RegimeComputation) {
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

export function mapItr1(ret: TaxReturn, comp: RegimeComputation): unknown {
  // "OptingOutOfNewTaxRegime": Y = opted out (old regime); N = new regime.
  const optOutOfNew = comp.regime === "new" ? "N" : "Y";
  const inc = comp.income;
  const tax = comp.tax;
  const cfg = getConfig(ret.assessmentYear)[comp.regime];
  const version = ITR1_SCHEMA_VERSION[ret.assessmentYear];

  // Salary breakup, reconciled with the engine's net figure.
  const grossSalary = ret.salary.grossSalary;
  const exemptAllowances = ret.salary.exemptAllowances;
  const netSalary = Math.max(0, grossSalary - exemptAllowances);
  const stdDeduction = Math.min(cfg.standardDeduction, netSalary);
  const professionalTax = comp.regime === "old" ? ret.salary.professionalTax : 0;
  const deductionUs16 = stdDeduction + professionalTax;

  // House property (ITR-1 allows a single self-occupied property).
  const hp = ret.houseProperties[0];

  const deductions = mapDeductions(ret, comp);

  // Tax computation. `TotalTaxPayable` is the tax on total income before rebate
  // (slab tax + special-rate capital-gains tax); the engine's rounded
  // `totalLiability` is authoritative for the net figure.
  const taxOnTotalIncome = tax.slabTax + tax.capitalGainsTax;
  const taxAfterRebate = Math.max(0, taxOnTotalIncome - tax.rebate87A);

  const tdsSalary = ret.taxesPaid.tdsSalary;
  const tdsOther = ret.taxesPaid.tdsOther;

  const name = splitName(ret.personal.name);

  return {
    ITR: {
      ITR1: {
        CreationInfo: {
          SWVersionNo: "1.0",
          SWCreatedBy: "SW_ITR_ASSISTANT",
          JSONCreatedBy: "SW_ITR_ASSISTANT",
          JSONCreationDate: new Date().toISOString().slice(0, 10),
          IntermediaryCity: "NA",
          Digest: "-",
        },
        Form_ITR1: {
          FormName: "ITR1",
          Description:
            "For Indl having Income from Salary, One House Property, Other Sources (Interest etc.)",
          AssessmentYear: ret.assessmentYear.replace("-", ""),
          SchemaVer: version.schemaVer,
          FormVer: version.formVer,
        },
        PersonalInfo: {
          AssesseeName: name,
          PAN: ret.personal.pan,
          Address: {
            ResidenceNo: ret.personal.address,
            CountryCode: "91",
            EmailAddress: ret.personal.email,
            MobileNo: ret.personal.mobile,
          },
          DOB: ret.personal.dateOfBirth,
        },
        FilingStatus: {
          ReturnFileSec: 11, // 11 = filed u/s 139(1), on or before due date.
          OptingOutOfNewTaxRegime: optOutOfNew,
          ResidentialStatus: RESIDENTIAL_STATUS_CODE[ret.personal.residentialStatus],
          // Nature of employment is not captured by the model; default to "OTH"
          // (Others / private sector) when there is salary income.
          NatureOfEmployment: grossSalary > 0 ? "OTH" : undefined,
        },
        ITR1_IncomeDeductions: {
          GrossSalary: grossSalary,
          Salary: grossSalary,
          PerquisitesValue: 0,
          ProfitsInLieuOfSalary: 0,
          AllwncExemptUs10: { TotalAllwncExemptUs10: exemptAllowances },
          NetSalary: netSalary,
          DeductionUs16: deductionUs16,
          DeductionUs16ia: stdDeduction,
          ProfessionalTaxUs16iii: professionalTax,
          IncomeFromSal: inc.salary,
          TypeOfHP: hp ? hp.type : undefined,
          Interest_Payable_Borrowed_Capital: hp ? hp.homeLoanInterest : 0,
          TotalIncomeOfHP: inc.houseProperty,
          IncomeOthSrc: inc.otherSources,
          GrossTotIncome: inc.salary + inc.houseProperty + inc.otherSources,
          DeductUndChapVIA: deductions.DeductUndChapVIA,
          UsrDeductUndChapVIA: deductions.UsrDeductUndChapVIA,
          DeductionUnderScheduleVIA: inc.chapterVIA,
          TotalIncome: inc.totalIncome,
        },
        ITR1_TaxComputation: {
          TotalTaxPayable: taxOnTotalIncome,
          Rebate87A: tax.rebate87A,
          TaxPayableOnRebate: taxAfterRebate,
          Surcharge: tax.surcharge,
          EducationCess: tax.cess,
          GrossTaxLiability: tax.totalLiability,
          NetTaxLiability: tax.totalLiability,
          TotalIntrstPay: 0,
          TotTaxPlusIntrstPayb: tax.totalLiability,
        },
        TDSonSalaries: {
          TDSonSalary: [],
          TotalTDSonSalaries: tdsSalary,
        },
        TDSonOthThanSals: {
          TDSonOthThanSal: [],
          TotalTDSonOthThanSals: tdsOther,
        },
        TaxPayments: {
          TaxPayment: [],
          TotalTaxPayments:
            ret.taxesPaid.advanceTax + ret.taxesPaid.selfAssessmentTax,
        },
        TaxPaid: {
          TaxesPaid: {
            TDS: tdsSalary + tdsOther,
            TCS: 0,
            AdvanceTax: ret.taxesPaid.advanceTax,
            SelfAssessmentTax: ret.taxesPaid.selfAssessmentTax,
            TotalTaxesPaid: comp.taxesPaid,
          },
          BalTaxPayable: comp.balancePayable,
        },
        Refund: {
          RefundDue: comp.refund,
          // Bank-account details are not captured by the model but are mandatory
          // for a refund — this must be completed on the portal before filing.
          BankAccountDtls: { AddtnlBankDetails: [] },
        },
        Verification: {
          Declaration: {
            AssesseeVerName: ret.personal.name,
            AssesseeVerPAN: ret.personal.pan,
            Capacity: "S", // S = Self.
          },
          Place: "",
          Date: "",
        },
      },
    },
  };
}
