import type { Deductions, OtherSourcesIncome } from "../model/return";
import type {
  ChapterVIACapsConfig,
  InterestDeductionConfig,
} from "../config/types";

/**
 * Interest-income deduction under the old regime. 80TTA and 80TTB are mutually
 * exclusive:
 *  - A *resident senior citizen* (age >= `cfg.s80TTB.minAge`) claims 80TTB: up to
 *    `cfg.s80TTB.cap` against **all** interest income (savings + fixed deposits).
 *  - Everyone else claims 80TTA: up to `cfg.s80TTA` against **savings-bank**
 *    interest only.
 * The higher senior deduction (like the senior basic exemption) is available only
 * to residents, so a non-resident of any age falls back to 80TTA. In both cases
 * the claim is further limited to the interest actually earned.
 */
function interestDeduction(
  deductions: Deductions,
  otherSources: OtherSourcesIncome,
  cfg: InterestDeductionConfig,
  age: number | null,
  isResident: boolean,
): number {
  const isSenior = isResident && age !== null && age >= cfg.s80TTB.minAge;
  if (isSenior) {
    const totalInterest =
      otherSources.savingsInterest + otherSources.fixedDepositInterest;
    return Math.min(deductions.s80TTB, cfg.s80TTB.cap, totalInterest);
  }
  return Math.min(deductions.s80TTA, cfg.s80TTA, otherSources.savingsInterest);
}

/**
 * 80D health-insurance deduction, capped at the age-appropriate statutory limit.
 * The senior limit applies from `cfg.seniorMinAge` (age 60); a `null` age (blank
 * DOB) conservatively uses the non-senior limit. Unlike 80TTB the senior 80D
 * limit is not residency-gated, so age alone selects the band. See
 * `ChapterVIACapsConfig.s80D` for the modelling simplifications (single figure,
 * no separate parents' bucket).
 */
function medicalInsuranceDeduction(
  claimed: number,
  cfg: ChapterVIACapsConfig["s80D"],
  age: number | null,
): number {
  const cap = age !== null && age >= cfg.seniorMinAge ? cfg.senior : cfg.self;
  return Math.min(Math.max(0, claimed), cap);
}

/**
 * 80G donation deduction, capped at the §80G(4) aggregate qualifying limit:
 * `cfg.qualifyingLimitRate` of gross total income. See
 * `ChapterVIACapsConfig.s80G` for the modelling simplifications (single figure,
 * no 50%/100% donee-category split, GTI used as a proxy for adjusted GTI).
 */
function donationDeduction(
  claimed: number,
  grossTotalIncome: number,
  cfg: ChapterVIACapsConfig["s80G"],
): number {
  const qualifyingLimit = Math.floor(
    Math.max(0, grossTotalIncome) * cfg.qualifyingLimitRate,
  );
  return Math.min(Math.max(0, claimed), qualifyingLimit);
}

/**
 * Total Chapter VI-A deductions (old regime only). Each modelled component is
 * capped at its statutory limit, with every cap/rate read from `caps` (nothing is
 * hardcoded here):
 *  - 80C and 80CCD(1B): fixed rupee ceilings.
 *  - 80D: age-banded ceiling (senior uplift from `caps.s80D.seniorMinAge`).
 *  - 80G: capped at `caps.s80G.qualifyingLimitRate` of `grossTotalIncome`.
 *  - 80TTA/80TTB: age- and residency-dependent — see `interestDeduction`.
 * `deductions.other` (miscellaneous Chapter VI-A claims not modelled per-section)
 * is passed through uncapped.
 */
export function totalChapterVIA(
  deductions: Deductions,
  otherSources: OtherSourcesIncome,
  grossTotalIncome: number,
  caps: ChapterVIACapsConfig,
  interestCfg: InterestDeductionConfig,
  age: number | null,
  isResident: boolean,
): number {
  const s80C = Math.min(deductions.s80C, caps.s80C);
  const s80CCD1B = Math.min(deductions.s80CCD1B, caps.s80CCD1B);
  const s80D = medicalInsuranceDeduction(deductions.s80D, caps.s80D, age);
  const s80G = donationDeduction(deductions.s80G, grossTotalIncome, caps.s80G);
  const interest = interestDeduction(
    deductions,
    otherSources,
    interestCfg,
    age,
    isResident,
  );
  return s80C + s80CCD1B + s80D + s80G + interest + deductions.other;
}
