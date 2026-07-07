import type { RebateConfig } from "../config/types";

/**
 * Section 87A rebate.
 *
 * Rebate is available only to **resident** individuals (callers pass `isResident`);
 * a non-resident (NRI) gets no rebate. An RNOR is a resident and does qualify. It is
 * further available only if total income is within `totalIncomeLimit`, and is capped
 * at `maxRebate`. It applies
 * against normal (slab-rate) tax — it cannot be set off against tax on special-rate
 * LTCG u/s 112A, so callers pass `slabTaxAmount` (tax on normal income) as the ceiling.
 *
 * Marginal relief (new regime, AY 2026-27): if total income marginally exceeds the
 * limit, tax payable is capped so it does not exceed (totalIncome - limit). This
 * prevents a Rs 1 increase over the limit from creating a large tax jump.
 */
export function rebate87A(
  totalIncome: number,
  slabTaxAmount: number,
  cfg: RebateConfig,
  isResident: boolean,
): number {
  if (!isResident) return 0;
  if (totalIncome <= cfg.totalIncomeLimit) {
    return Math.min(slabTaxAmount, cfg.maxRebate);
  }
  return 0;
}

/**
 * Marginal relief above the rebate threshold: the tax (on normal income, before
 * surcharge/cess) should not exceed the amount by which income exceeds the limit.
 * Returns the additional relief to subtract from `slabTaxAmount`. Like the rebate
 * itself, this relief is available only to resident individuals.
 */
export function rebateMarginalRelief(
  totalIncome: number,
  slabTaxAmount: number,
  cfg: RebateConfig,
  isResident: boolean,
): number {
  if (!isResident) return 0;
  if (totalIncome <= cfg.totalIncomeLimit) return 0;
  const excessIncome = totalIncome - cfg.totalIncomeLimit;
  if (slabTaxAmount > excessIncome) {
    return slabTaxAmount - excessIncome;
  }
  return 0;
}
