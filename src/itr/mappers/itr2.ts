import type { AssessmentYear } from "../../config/types";
import type { HouseProperty, TaxReturn } from "../../model/return";
import type { RegimeComputation } from "../../engine/computeReturn";
import { housePropertyIncome } from "../../engine/incomeHeads";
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
 * Map a computed return into an ITR-2 JSON structure.
 *
 * ITR-2 covers individuals/HUFs with no business or professional income who fall
 * outside ITR-1 (Sahaj): capital gains beyond the small 112A allowance, more than
 * one house property or a let-out property, total income over Rs 50 lakh, or a
 * non-resident. It carries the same personal / salary / Chapter VI-A / tax blocks
 * as ITR-1 (shared via `./shared`) plus the extra schedules ITR-1 cannot hold —
 * Schedule HP (house property, itemised), Schedule CG (capital gains) and
 * Schedule OS (other sources).
 *
 * The key names and nesting follow the shape of the Income Tax Department's ITR-2
 * JSON schema (Form_ITR2 / PartA_GEN1 / ScheduleS / ScheduleHP / ScheduleCGFor23 /
 * ScheduleOS / ScheduleVIA / PartB-TI / PartB_TTI / Verification).
 *
 * IMPORTANT: the official schema is large and revised yearly. Before uploading,
 * reconcile this output against the current schema from incometax.gov.in and
 * validate with `validateItrJson`. Fields the model does not capture (deductor-wise
 * TDS/challan detail, bank-account numbers, indexed cost detail) are emitted as
 * empty schedules with correct engine-reconciled totals, so the structure is
 * complete but must be completed on the portal before filing. No tax rates/caps
 * are inlined here — every rate/cap comes from config, every total from the engine.
 */

/**
 * Per-AY ITR-2 schema/form version strings — a documented placeholder to be
 * reconciled against the schema downloaded from incometax.gov.in (see itr1.ts /
 * validate.ts). Not tax data, so kept here rather than in the rate config.
 */
const ITR2_SCHEMA_VERSION: Record<AssessmentYear, { schemaVer: string; formVer: string }> = {
  "2025-26": { schemaVer: "Ver1.0", formVer: "Ver1.0" },
  "2026-27": { schemaVer: "Ver1.0", formVer: "Ver1.0" },
};

/**
 * One property's Schedule HP line. Income per property comes from the engine's
 * `housePropertyIncome` so the mapper never re-implements the NAV / 30% standard
 * deduction / interest logic. The head total (`inc.houseProperty`) is separately
 * authoritative because it applies the overall set-off cap the engine enforces.
 */
function mapHouseProperty(hp: HouseProperty, regime: RegimeComputation["regime"]) {
  const netAnnualValue = Math.max(0, hp.annualRent - hp.municipalTaxes);
  const isLetOut = hp.type === "LOP";
  return {
    ifLetOut: isLetOut ? "L" : "S",
    PropertyOwner: "SE", // Self; co-ownership share is not captured by the model.
    Rentdetails: {
      AnnualLetableValue: isLetOut ? hp.annualRent : 0,
      TaxPaidlocalAuth: isLetOut ? hp.municipalTaxes : 0,
      AnnualValue: isLetOut ? netAnnualValue : 0,
      // 30% standard deduction applies to a let-out property's net annual value.
      StandardDeduction: isLetOut ? Math.round(netAnnualValue * 0.3) : 0,
      IntOnBorwCap: hp.homeLoanInterest,
    },
    IncomeOfHP: housePropertyIncome(hp, regime),
  };
}

/**
 * Schedule CG. The engine (`comp.capitalGains`) owns the taxable-gain and tax
 * figures — including the 112A annual exemption and per-period loss flooring — so
 * this block reports the engine breakdown (tax per section) and the engine's
 * taxable total. The per-section `GrossGain` is a raw input echo (sum of the lots
 * declared under that section, before exemption/flooring) — the engine's
 * `TotalTaxableCapGains` is authoritative, mirroring the allowed-vs-claimed split
 * used for Chapter VI-A.
 */
function mapCapitalGains(ret: TaxReturn, comp: RegimeComputation) {
  const cg = comp.capitalGains;
  const grossBySection = { "111A": 0, "112A": 0, "112": 0 };
  for (const e of ret.capitalGains) grossBySection[e.section] += e.gain;

  return {
    ShortTermCapGainFor23: {
      EquityMFonSTT111A: {
        GrossGain: grossBySection["111A"],
        TaxOnSTCG: cg.breakdown.stcg111A,
      },
    },
    LongTermCapGainFor23: {
      EquityMFonSTT112A: {
        GrossGain: grossBySection["112A"],
        TaxOnLTCG: cg.breakdown.ltcg112A,
      },
      OtherAssets112: {
        GrossGain: grossBySection["112"],
        TaxOnLTCG: cg.breakdown.ltcg112,
      },
    },
    // Individual lots echoed for portal completion (cost/indexation to be filled in).
    CapGainEntries: ret.capitalGains.map((e) => ({
      Section: e.section,
      Gain: e.gain,
      DateOfTransfer: e.saleDate,
    })),
    TotalTaxableCapGains: comp.income.capitalGainsTaxable,
    TotalTaxOnCapGains: comp.tax.capitalGainsTax,
  };
}

/** Schedule OS — income from other sources, itemised, totalled by the engine. */
function mapOtherSources(ret: TaxReturn, comp: RegimeComputation) {
  const os = ret.otherSources;
  return {
    IncOthThanOwnRaceHorse: {
      InterestGross: os.savingsInterest + os.fixedDepositInterest,
      DividendGross: os.dividends,
      AnyOtherIncome: os.other,
      BalanceNoRaceHorse: comp.income.otherSources,
    },
    TotIncFromOS: comp.income.otherSources,
  };
}

export function mapItr2(ret: TaxReturn, comp: RegimeComputation): unknown {
  // "OptingOutOfNewTaxRegime": Y = opted out (old regime); N = new regime.
  const optOutOfNew = comp.regime === "new" ? "N" : "Y";
  const inc = comp.income;
  const tax = comp.tax;
  const version = ITR2_SCHEMA_VERSION[ret.assessmentYear];

  const sal = salaryBreakup(ret, comp);
  const deductions = mapChapterVIA(ret, comp);
  const { taxOnTotalIncome, taxAfterRebate } = taxLines(comp);
  const paid = taxesPaidSummary(ret, comp);

  // Gross total income across every head, before Chapter VI-A deductions.
  const grossTotalIncome =
    inc.salary + inc.houseProperty + inc.otherSources + inc.capitalGainsTaxable;

  return {
    ITR: {
      ITR2: {
        CreationInfo: creationInfo(),
        Form_ITR2: {
          FormName: "ITR2",
          Description:
            "For Individuals and HUFs not having income from profits and gains of business or profession",
          AssessmentYear: ret.assessmentYear.replace("-", ""),
          SchemaVer: version.schemaVer,
          FormVer: version.formVer,
        },
        PartA_GEN1: {
          PersonalInfo: personalInfo(ret),
          FilingStatus: {
            ReturnFileSec: 11, // 11 = filed u/s 139(1), on or before due date.
            OptingOutOfNewTaxRegime: optOutOfNew,
            ResidentialStatus: RESIDENTIAL_STATUS_CODE[ret.personal.residentialStatus],
            NatureOfEmployment: sal.grossSalary > 0 ? "OTH" : undefined,
          },
        },
        ScheduleS: {
          Salaries: [],
          TotalGrossSalary: sal.grossSalary,
          AllwncExemptUs10: { TotalAllwncExemptUs10: sal.exemptAllowances },
          NetSalary: sal.netSalary,
          DeductionUnderSection16: sal.deductionUs16,
          DeductionUs16ia: sal.stdDeduction,
          ProfessionalTaxUs16iii: sal.professionalTax,
          TotIncUnderHeadSalaries: inc.salary,
        },
        ScheduleHP: {
          PropertyDetails: ret.houseProperties.map((hp) =>
            mapHouseProperty(hp, comp.regime),
          ),
          TotalIncomeChargeableUnHP: inc.houseProperty,
        },
        ScheduleCGFor23: mapCapitalGains(ret, comp),
        ScheduleOS: mapOtherSources(ret, comp),
        ScheduleVIA: {
          DeductUndChapVIA: deductions.DeductUndChapVIA,
          UsrDeductUndChapVIA: deductions.UsrDeductUndChapVIA,
        },
        "PartB-TI": {
          Salaries: inc.salary,
          IncomeFromHP: inc.houseProperty,
          CapGain: {
            TotalCapGains: inc.capitalGainsTaxable,
          },
          IncFromOS: { TotIncFromOS: inc.otherSources },
          GrossTotalIncome: grossTotalIncome,
          DeductionsUnderScheduleVIA: inc.chapterVIA,
          TotalIncome: inc.totalIncome,
        },
        PartB_TTI: {
          ComputationOfTaxLiability: {
            TaxPayableOnTI: {
              TaxAtNormalRatesOnAggrInc: tax.slabTax,
              TaxAtSpecialRates: tax.capitalGainsTax,
              TotalTaxOnIncome: taxOnTotalIncome,
            },
            Rebate87A: tax.rebate87A,
            TaxPayableOnRebate: taxAfterRebate,
            Surcharge: tax.surcharge,
            EducationCess: tax.cess,
            GrossTaxLiability: tax.totalLiability,
            NetTaxLiability: tax.totalLiability,
            TotalIntrstPay: 0,
            TotTaxPlusIntrstPayb: tax.totalLiability,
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
            // for a refund — complete this on the portal before filing.
            BankAccountDtls: { AddtnlBankDetails: [] },
          },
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
        Verification: verification(ret),
      },
    },
  };
}
