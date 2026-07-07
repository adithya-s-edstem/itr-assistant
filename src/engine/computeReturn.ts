import type { Regime, TaxConfig } from "../config/types";
import { getConfig } from "../config";
import type { TaxReturn } from "../model/return";
import { ageForFinancialYear, slabsForAge } from "./age";
import { computeCapitalGains, type CapitalGainsResult } from "./capitalGains";
import { computeCess } from "./cess";
import { chapterVIABreakdown, type ChapterVIABreakdown } from "./deductions";
import {
  aggregateNormalIncome,
  businessIncome,
  otherSourcesIncome,
  salaryIncome,
  totalHousePropertyIncome,
} from "./incomeHeads";
import { rebate87A, rebateMarginalRelief } from "./rebate";
import { roundIncome288A } from "./round288A";
import { slabTax } from "./slabTax";
import { computeSurcharge } from "./surcharge";

/** Section 288B: round final tax liability to the nearest multiple of ten. */
function roundToTen(amount: number): number {
  return Math.round(amount / 10) * 10;
}

/**
 * Section 80CCD(2) — deduction for the employer's contribution to the employee's
 * NPS account. Unlike the rest of Chapter VI-A, it is allowed under BOTH the old
 * and the new regime, so it is applied regardless of `allowsChapterVIA`. The
 * deduction is limited to `rate` × salary (basic + DA), where `rate` comes from
 * config per regime (14% new / 10% old, non-government), and cannot exceed the
 * contribution actually made. The cap is floored to whole rupees.
 */
function employerNpsDeduction(
  basicSalary: number,
  contribution: number,
  rate: number,
): number {
  const cap = Math.floor(Math.max(0, basicSalary) * rate);
  return Math.min(Math.max(0, contribution), cap);
}

export interface RegimeComputation {
  regime: Regime;
  /** Sum of taxes paid via TDS / advance / self-assessment. */
  taxesPaid: number;
  income: {
    salary: number;
    houseProperty: number;
    business: number;
    otherSources: number;
    /** Slab-rate income after Chapter VI-A deductions. */
    taxableNormal: number;
    chapterVIA: number;
    /**
     * Engine-allowed Chapter VI-A deductions itemised per section. Its `total`
     * equals `chapterVIA`; the ITR mappers consume it directly for the allowed
     * (DeductUndChapVIA) breakup instead of re-deriving any caps.
     */
    chapterVIABreakdown: ChapterVIABreakdown;
    capitalGainsTaxable: number;
    /** Total income = taxable normal + taxable capital gains. */
    totalIncome: number;
  };
  tax: {
    slabTax: number;
    capitalGainsTax: number;
    rebate87A: number;
    surcharge: number;
    cess: number;
    /** Final rounded liability. */
    totalLiability: number;
  };
  capitalGains: CapitalGainsResult;
  /** Positive => balance payable; use `refund` for the opposite. */
  balancePayable: number;
  refund: number;
}

export interface ReturnComputation {
  assessmentYear: string;
  old: RegimeComputation;
  new: RegimeComputation;
  /** Regime with the lower total liability. */
  recommended: Regime;
  savings: number;
}

function computeRegime(
  ret: TaxReturn,
  config: TaxConfig,
  regime: Regime,
): RegimeComputation {
  const regimeCfg = config[regime];

  const salary = salaryIncome(ret.salary, regimeCfg, regime);
  const houseProperty = totalHousePropertyIncome(ret.houseProperties, regime);
  // May be negative (a non-presumptive business loss). Preserved for reporting and
  // routed through §71 inter-head set-off below rather than floored to zero.
  const business = businessIncome(ret.business);
  const other = otherSourcesIncome(ret.otherSources);
  // §71 set-off: a business loss is absorbed only by non-salary heads (house
  // property + other sources); salary is protected. See `aggregateNormalIncome`.
  const normalGross = aggregateNormalIncome(salary, houseProperty, business, other);

  // An RNOR (resident but not ordinarily resident) is still a resident; only a
  // non-resident (NRI) is denied resident-only benefits (87A rebate below, the
  // senior/super-senior basic-exemption bands, and the 80TTB interest deduction).
  const isResident = ret.personal.residentialStatus !== "NRI";
  // Age as on 1 April of the assessment year — drives both the senior basic
  // exemption and the 80TTA/80TTB choice.
  const age = ageForFinancialYear(ret.personal.dateOfBirth, config.financialYear);

  // Old-regime Chapter VI-A block, itemised per section (all zero in the new
  // regime, which disallows it). Exposed on the computation so the ITR mappers can
  // consume the engine-allowed per-section amounts directly rather than re-deriving
  // caps or backing the interest line out of the total.
  const oldBreakdown: ChapterVIABreakdown =
    regime === "old" &&
    regimeCfg.allowsChapterVIA &&
    regimeCfg.interestDeduction &&
    regimeCfg.chapterVIACaps
      ? chapterVIABreakdown(
          ret.deductions,
          ret.otherSources,
          // Gross total income (before Chapter VI-A) is the base for the 80G
          // qualifying limit. It excludes special-rate capital gains, matching
          // the statutory "adjusted gross total income" exclusion.
          normalGross,
          regimeCfg.chapterVIACaps,
          regimeCfg.interestDeduction,
          age,
          isResident,
        )
      : { s80C: 0, s80CCD1B: 0, s80D: 0, s80G: 0, s80CCD2: 0, interest: 0, other: 0, total: 0 };
  // 80CCD(2) (employer's NPS) is a Chapter VI-A deduction allowed under BOTH
  // regimes, so it is folded into the breakdown on top of the old-regime-only block
  // above (which is zero for the new regime). Folding it into `chapterVIA` keeps it
  // in the reported total-deductions figure (and the ITR Chapter VI-A total).
  const s80CCD2 = employerNpsDeduction(
    ret.salary.basicSalary,
    ret.deductions.s80CCD2,
    regimeCfg.s80CCD2Rate,
  );
  const viaBreakdown: ChapterVIABreakdown = {
    ...oldBreakdown,
    s80CCD2,
    total: oldBreakdown.total + s80CCD2,
  };
  const chapterVIA = viaBreakdown.total;
  // §288A: round the slab-rate taxable income to the nearest ₹10 before tax is
  // charged on it. Odd-rupee figures reach this line routinely (e.g. the 30%
  // house-property standard deduction, or interest income), and the official
  // calculator taxes the §288A-rounded figure — so we round here rather than at
  // the tax step. (§288B still rounds the *final* liability below.)
  const taxableNormal = roundIncome288A(Math.max(0, normalGross - chapterVIA));

  // The old-regime basic exemption rises for senior/super-senior citizens, but the
  // higher exemption is available only to *resident* individuals — a non-resident
  // of any age gets the ordinary exemption. So pick the age-banded slab set only
  // for residents; NRIs always use the default slabs.
  const slabs = isResident ? slabsForAge(regimeCfg, age) : regimeCfg.slabs;

  // A resident whose slab-rate income does not use up the basic exemption (the
  // nil-rate leading slab band) may set the unused portion against special-rate
  // capital gains — provisos to §111A(1)/§112(2)/§112A(4). The band comes from
  // the applicable slab set (so senior/super-senior uplifts flow through). NRIs
  // and anyone whose normal income already exhausts the band get no adjustment.
  const basicExemption = slabs[0]?.rate === 0 ? (slabs[0].upTo ?? 0) : 0;
  const unusedBasicExemption = isResident
    ? Math.max(0, basicExemption - taxableNormal)
    : 0;

  const cg = computeCapitalGains(
    ret.capitalGains,
    config.capitalGains,
    unusedBasicExemption,
    ret.broughtForwardCapitalLosses,
  );
  const totalIncome = taxableNormal + cg.taxableGains;

  const normalTax = slabTax(taxableNormal, slabs);
  const specialTax = cg.tax;

  // 87A rebate applies only against normal (slab) tax, never against special-rate
  // capital-gains tax. Rebate and marginal relief are mutually exclusive, and both
  // are available only to resident individuals.
  const rebate = rebate87A(totalIncome, normalTax, regimeCfg.rebate, isResident);
  const marginalRelief = rebateMarginalRelief(
    totalIncome,
    normalTax,
    regimeCfg.rebate,
    isResident,
  );
  const totalRebate = rebate + marginalRelief;
  const normalTaxAfterRebate = Math.max(0, normalTax - totalRebate);

  const taxAfterRebate = normalTaxAfterRebate + specialTax;
  const surcharge = computeSurcharge(
    normalTaxAfterRebate,
    taxableNormal,
    cg.breakdown,
    cg.specialRateLots,
    totalIncome,
    regimeCfg,
    (inc) => slabTax(inc, slabs),
  );
  const cess = computeCess(taxAfterRebate + surcharge, config.cessRate);
  const totalLiability = roundToTen(taxAfterRebate + surcharge + cess);

  const taxesPaid =
    ret.taxesPaid.tdsSalary +
    ret.taxesPaid.tdsOther +
    ret.taxesPaid.advanceTax +
    ret.taxesPaid.selfAssessmentTax;
  const balance = totalLiability - taxesPaid;

  return {
    regime,
    taxesPaid,
    income: {
      salary,
      houseProperty,
      business,
      otherSources: other,
      taxableNormal,
      chapterVIA,
      chapterVIABreakdown: viaBreakdown,
      capitalGainsTaxable: cg.taxableGains,
      totalIncome,
    },
    tax: {
      slabTax: normalTax,
      capitalGainsTax: specialTax,
      rebate87A: totalRebate,
      surcharge,
      cess,
      totalLiability,
    },
    capitalGains: cg,
    balancePayable: Math.max(0, balance),
    refund: Math.max(0, -balance),
  };
}

/** Compute the return under both regimes and recommend the cheaper one. */
export function computeReturn(ret: TaxReturn): ReturnComputation {
  const config = getConfig(ret.assessmentYear);
  const oldC = computeRegime(ret, config, "old");
  const newC = computeRegime(ret, config, "new");
  const recommended: Regime =
    newC.tax.totalLiability <= oldC.tax.totalLiability ? "new" : "old";
  const savings = Math.abs(oldC.tax.totalLiability - newC.tax.totalLiability);
  return {
    assessmentYear: ret.assessmentYear,
    old: oldC,
    new: newC,
    recommended,
    savings,
  };
}
