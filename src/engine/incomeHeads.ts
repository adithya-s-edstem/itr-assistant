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
  const afterExempt = Math.max(0, salary.grossSalary - salary.exemptAllowances);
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

export function businessIncome(business: BusinessIncome): number {
  const income = business.isPresumptive ? business.presumptiveIncome : business.netProfit;
  return Math.max(0, income);
}

export function otherSourcesIncome(other: OtherSourcesIncome): number {
  return (
    other.savingsInterest + other.fixedDepositInterest + other.dividends + other.other
  );
}
