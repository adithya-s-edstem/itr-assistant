import type { Deductions, OtherSourcesIncome } from "../model/return";
import type { InterestDeductionConfig } from "../config/types";

/** Statutory caps for Chapter VI-A deductions modelled here. */
const CAP_80C = 150000;
const CAP_80CCD1B = 50000;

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
 * Total Chapter VI-A deductions (old regime only). Each component is capped at its
 * statutory limit. The savings/interest component is 80TTA or 80TTB depending on
 * the taxpayer's age and residency — see `interestDeduction`.
 */
export function totalChapterVIA(
  deductions: Deductions,
  otherSources: OtherSourcesIncome,
  interestCfg: InterestDeductionConfig,
  age: number | null,
  isResident: boolean,
): number {
  const s80C = Math.min(deductions.s80C, CAP_80C);
  const s80CCD1B = Math.min(deductions.s80CCD1B, CAP_80CCD1B);
  const interest = interestDeduction(
    deductions,
    otherSources,
    interestCfg,
    age,
    isResident,
  );
  return (
    s80C + s80CCD1B + interest + deductions.s80D + deductions.s80G + deductions.other
  );
}
