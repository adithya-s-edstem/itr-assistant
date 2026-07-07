import type { AssessmentYear } from "../../config/types";
import type { TaxReturn } from "../../model/return";
import type { RegimeComputation } from "../../engine/computeReturn";
import {
  RESIDENTIAL_STATUS_CODE,
  creationInfo,
  mapChapterVIA,
  personalInfo,
  salaryBreakup,
  taxLines,
  taxesPaidSummary,
  verification,
} from "./shared";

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

export function mapItr1(ret: TaxReturn, comp: RegimeComputation): unknown {
  // "OptingOutOfNewTaxRegime": Y = opted out (old regime); N = new regime.
  const optOutOfNew = comp.regime === "new" ? "N" : "Y";
  const inc = comp.income;
  const tax = comp.tax;
  const version = ITR1_SCHEMA_VERSION[ret.assessmentYear];

  // Salary breakup, reconciled with the engine's net figure.
  const sal = salaryBreakup(ret, comp);
  const grossSalary = sal.grossSalary;

  // House property (ITR-1 allows a single self-occupied property).
  const hp = ret.houseProperties[0];

  const deductions = mapChapterVIA(ret, comp);

  // Tax computation. `TotalTaxPayable` is the tax on total income before rebate
  // (slab tax + special-rate capital-gains tax); the engine's rounded
  // `totalLiability` is authoritative for the net figure.
  const { taxOnTotalIncome, taxAfterRebate } = taxLines(comp);

  const paid = taxesPaidSummary(ret, comp);

  return {
    ITR: {
      ITR1: {
        CreationInfo: creationInfo(),
        Form_ITR1: {
          FormName: "ITR1",
          Description:
            "For Indl having Income from Salary, One House Property, Other Sources (Interest etc.)",
          AssessmentYear: ret.assessmentYear.replace("-", ""),
          SchemaVer: version.schemaVer,
          FormVer: version.formVer,
        },
        PersonalInfo: personalInfo(ret),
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
          AllwncExemptUs10: { TotalAllwncExemptUs10: sal.exemptAllowances },
          NetSalary: sal.netSalary,
          DeductionUs16: sal.deductionUs16,
          DeductionUs16ia: sal.stdDeduction,
          ProfessionalTaxUs16iii: sal.professionalTax,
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
          TotalTDSonSalaries: paid.tdsSalary,
        },
        TDSonOthThanSals: {
          TDSonOthThanSal: [],
          TotalTDSonOthThanSals: paid.tdsOther,
        },
        TaxPayments: {
          TaxPayment: [],
          TotalTaxPayments: paid.advanceTax + paid.selfAssessmentTax,
        },
        TaxPaid: {
          TaxesPaid: {
            TDS: paid.tdsTotal,
            TCS: 0,
            AdvanceTax: paid.advanceTax,
            SelfAssessmentTax: paid.selfAssessmentTax,
            TotalTaxesPaid: paid.totalTaxesPaid,
          },
          BalTaxPayable: paid.balancePayable,
        },
        Refund: {
          RefundDue: paid.refund,
          // Bank-account details are not captured by the model but are mandatory
          // for a refund — this must be completed on the portal before filing.
          BankAccountDtls: { AddtnlBankDetails: [] },
        },
        Verification: verification(ret),
      },
    },
  };
}
