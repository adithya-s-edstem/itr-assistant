import type { RegimeConfig, Regime } from "../config/types";
import type {
  HouseProperty,
  OtherSourcesIncome,
  SalaryIncome,
  BusinessIncome,
} from "../model/return";

/** Overall cap on house-property loss that can be set off against other heads. */
const HOUSE_PROPERTY_LOSS_CAP = 200000;

/** Taxable salary after exempt allowances, standard deduction and professional tax. */
export function salaryIncome(
  salary: SalaryIncome,
  regimeCfg: RegimeConfig,
  regime: Regime,
): number {
  // HRA (§10(13A)) and LTA (§10(5)) exemptions — the allowances captured by
  // salary.exemptAllowances (see the salary interview) — are allowed only in the
  // old regime; under §115BAC (new regime) they are withdrawn and the allowances
  // are fully taxable. Subtract them only for the old regime, mirroring the
  // professional-tax treatment below.
  const exemptAllowances = regime === "old" ? salary.exemptAllowances : 0;
  const afterExempt = Math.max(0, salary.grossSalary - exemptAllowances);
  const stdDeduction = Math.min(regimeCfg.standardDeduction, afterExempt);
  // Professional tax (Section 16(iii)) is allowed only in the old regime.
  const profTax = regime === "old" ? salary.professionalTax : 0;
  return Math.max(0, afterExempt - stdDeduction - profTax);
}

/**
 * Income from one house property.
 *  - Self-occupied (SOP): interest deduction u/s 24(b) up to Rs 2,00,000, old regime
 *    only; in the new regime SOP interest is not deductible.
 *  - Let-out (LOP): NAV = rent - municipal taxes; 30% standard deduction; less
 *    interest (no cap).
 */
export function housePropertyIncome(
  hp: HouseProperty,
  regime: Regime,
): number {
  if (hp.type === "SOP") {
    if (regime === "new") return 0;
    return -Math.min(hp.homeLoanInterest, HOUSE_PROPERTY_LOSS_CAP);
  }
  const nav = Math.max(0, hp.annualRent - hp.municipalTaxes);
  const standardDeduction = nav * 0.3;
  return nav - standardDeduction - hp.homeLoanInterest;
}

/** Aggregate income across all house properties, capping net loss set-off. */
export function totalHousePropertyIncome(
  properties: HouseProperty[],
  regime: Regime,
): number {
  const total = properties.reduce((sum, hp) => sum + housePropertyIncome(hp, regime), 0);
  return total < 0 ? Math.max(total, -HOUSE_PROPERTY_LOSS_CAP) : total;
}

/**
 * Net income from business/profession. May be **negative**: a non-presumptive
 * business can report a loss (negative net profit), which must be preserved for
 * inter-head set-off in `computeRegime` rather than floored to zero here.
 * A presumptive business (44AD/44ADA) is a deemed profit and cannot be negative.
 */
export function businessIncome(business: BusinessIncome): number {
  if (business.isPresumptive) return Math.max(0, business.presumptiveIncome);
  return business.netProfit;
}

/**
 * Section 71 inter-head set-off of a business loss against the *non-salary*
 * normal-income heads.
 *
 * A loss under "Profits and gains of business or profession" may be set off
 * against income under any other head **except salary** (§71(2A)). Here the
 * normal-income pool is salary + house property + business + other sources, so a
 * business loss is absorbed only by house-property income and other-sources
 * income; salary is protected. What the model does NOT do: set off against
 * special-rate capital gains (that bucket is taxed separately), nor carry-forward
 * u/s 72 of any unabsorbed loss to future years — an unabsorbed loss is simply
 * dropped here (it can never reduce salary). Returns the aggregate normal income.
 */
export function aggregateNormalIncome(
  salary: number,
  houseProperty: number,
  business: number,
  otherSources: number,
): number {
  if (business >= 0) {
    return salary + houseProperty + business + otherSources;
  }
  // Heads (other than salary) available to absorb a business loss. A house-property
  // loss adds no absorptive capacity, so only positive house-property income counts.
  const absorbable = Math.max(0, houseProperty) + otherSources;
  const setOff = Math.min(-business, absorbable);
  // salary + houseProperty + otherSources is the income before the business head;
  // the business loss reduces it only up to `setOff`, leaving salary untouched.
  return salary + houseProperty + otherSources - setOff;
}

export function otherSourcesIncome(other: OtherSourcesIncome): number {
  return (
    other.savingsInterest + other.fixedDepositInterest + other.dividends + other.other
  );
}
