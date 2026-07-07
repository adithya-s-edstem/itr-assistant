import type { TaxReturn } from "../model/return";
import { computeCapitalGains } from "../engine/capitalGains";
import { getConfig } from "../config";

export type ItrForm = "ITR-1" | "ITR-2" | "ITR-3";

export interface FormSelection {
  form: ItrForm;
  /** Human-readable reasons that drove the selection. */
  reasons: string[];
}

const ITR1_INCOME_CAP = 5000000; // Rs 50 lakh
const ITR1_LTCG112A_CAP = 125000; // small 112A LTCG allowed in ITR-1 (AY 2026-27)

/**
 * Decide the applicable ITR form from the taxpayer's situation.
 *
 *  - ITR-3: any business/professional income.
 *  - ITR-2: capital gains beyond the small 112A allowance, more than one house
 *    property, total income over Rs 50L, or a non-resident.
 *  - ITR-1 (Sahaj): the simple resident salaried case otherwise.
 */
export function selectForm(ret: TaxReturn): FormSelection {
  const reasons: string[] = [];
  const config = getConfig(ret.assessmentYear);

  const hasBusiness =
    ret.business.netProfit > 0 || (ret.business.isPresumptive && ret.business.presumptiveIncome > 0);
  if (hasBusiness) {
    reasons.push("Has business/professional income");
    return { form: "ITR-3", reasons };
  }

  const cg = computeCapitalGains(ret.capitalGains, config.capitalGains);
  const only112A = ret.capitalGains.every((e) => e.section === "112A");
  const smallCapitalGains =
    ret.capitalGains.length === 0 ||
    (only112A && cg.taxableGains <= ITR1_LTCG112A_CAP);

  if (!smallCapitalGains) {
    reasons.push("Has capital gains beyond the ITR-1 allowance");
  }

  const letOutOrMultiple =
    ret.houseProperties.length > 1 ||
    ret.houseProperties.some((hp) => hp.type === "LOP");
  if (ret.houseProperties.length > 1) reasons.push("More than one house property");

  const totalNormalIsh =
    ret.salary.grossSalary +
    ret.otherSources.savingsInterest +
    ret.otherSources.fixedDepositInterest +
    ret.otherSources.dividends +
    ret.otherSources.other;
  if (totalNormalIsh > ITR1_INCOME_CAP) reasons.push("Total income exceeds Rs 50 lakh");

  const nonResident = ret.personal.residentialStatus !== "RES";
  if (nonResident) reasons.push("Not ordinarily resident / non-resident");

  const needsItr2 =
    !smallCapitalGains ||
    letOutOrMultiple ||
    totalNormalIsh > ITR1_INCOME_CAP ||
    nonResident;

  if (needsItr2) {
    return { form: "ITR-2", reasons };
  }

  reasons.push("Resident, income within Rs 50L, salary / one house / other sources only");
  return { form: "ITR-1", reasons };
}
