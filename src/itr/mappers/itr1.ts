import type { TaxReturn } from "../../model/return";
import type { RegimeComputation } from "../../engine/computeReturn";

/**
 * Map a computed return into an ITR-1 (Sahaj) JSON structure.
 *
 * The key names and nesting below follow the shape of the Income Tax Department's
 * ITR-1 JSON schema (Form_ITR1 / PersonalInfo / ITR1_IncomeDeductions /
 * ITR1_TaxComputation). IMPORTANT: the official schema is large and revised yearly.
 * Before uploading, reconcile this output against the current schema downloaded from
 * incometax.gov.in and validate with `validateItrJson` — treat this as a starting
 * skeleton, not a guaranteed-accepted file.
 */
export function mapItr1(ret: TaxReturn, comp: RegimeComputation): unknown {
  const regimeFlag = comp.regime === "new" ? "N" : "Y"; // "OptingOutOfNewRegime": Y=old
  const inc = comp.income;
  const tax = comp.tax;

  return {
    ITR: {
      ITR1: {
        CreationInfo: {
          SWVersionNo: "1.0",
          SWCreatedBy: "SW_ITR_ASSISTANT",
          JSONCreatedBy: "SW_ITR_ASSISTANT",
          IntermediaryCity: "NA",
          Digest: "-",
        },
        Form_ITR1: {
          FormName: "ITR1",
          Description: "For Indl having Income from Salary, One House Property, Other Sources (Interest etc.)",
          AssessmentYear: ret.assessmentYear.replace("-", ""),
          SchemaVer: "Ver1.0",
          FormVer: "Ver1.0",
        },
        PersonalInfo: {
          AssesseeName: { FirstName: ret.personal.name },
          PAN: ret.personal.pan,
          Address: { ResidenceNo: ret.personal.address },
          DOB: ret.personal.dateOfBirth,
          EmailAddress: ret.personal.email,
          MobileNo: ret.personal.mobile,
        },
        FilingStatus: {
          OptingOutOfNewTaxRegime: regimeFlag,
        },
        ITR1_IncomeDeductions: {
          GrossSalary: ret.salary.grossSalary,
          IncomeFromSal: inc.salary,
          TotalIncomeOfHP: inc.houseProperty,
          IncomeOthSrc: inc.otherSources,
          GrossTotIncome: inc.salary + inc.houseProperty + inc.otherSources,
          UsrDeductUndChapVIA: { TotalChapVIADeductions: inc.chapterVIA },
          TotalIncome: inc.totalIncome,
        },
        ITR1_TaxComputation: {
          TotalTaxPayable: tax.slabTax,
          Rebate87A: tax.rebate87A,
          Surcharge: tax.surcharge,
          EducationCess: tax.cess,
          GrossTaxLiability: tax.totalLiability,
          NetTaxLiability: tax.totalLiability,
        },
        TaxPaid: {
          TaxesPaid: {
            TDS: ret.taxesPaid.tdsSalary + ret.taxesPaid.tdsOther,
            AdvanceTax: ret.taxesPaid.advanceTax,
            SelfAssessmentTax: ret.taxesPaid.selfAssessmentTax,
            TotalTaxesPaid: comp.taxesPaid,
          },
          BalTaxAfterRelief: comp.balancePayable,
        },
        Refund: { RefundDue: comp.refund },
      },
    },
  };
}
