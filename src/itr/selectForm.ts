import type { TaxReturn } from "../model/return";
import { computeReturn } from "../engine/computeReturn";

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

  // Any business/professional activity requires ITR-3 — including a loss (negative
  // net profit) and a presumptive declaration of any amount. A non-presumptive net
  // profit of exactly zero with the presumptive flag off is treated as "no business".
  const hasBusiness = ret.business.isPresumptive || ret.business.netProfit !== 0;
  if (hasBusiness) {
    reasons.push(
      ret.business.netProfit < 0
        ? "Has a business/professional loss"
        : "Has business/professional income",
    );
    return { form: "ITR-3", reasons };
  }

  // Drive both the capital-gains allowance and the Rs 50L threshold off the engine's
  // computed figures rather than a hand-rolled sum: the ITR-1 cap is on *total income*
  // across every head (salary, house property, capital gains, other sources) net of
  // Chapter VI-A deductions, not just gross salary + other sources.
  const comp = computeReturn(ret);
  const rec = comp[comp.recommended];
  const cg = rec.capitalGains;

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

  const totalIncome = rec.income.totalIncome;
  if (totalIncome > ITR1_INCOME_CAP) reasons.push("Total income exceeds Rs 50 lakh");

  const nonResident = ret.personal.residentialStatus !== "RES";
  if (nonResident) reasons.push("Not ordinarily resident / non-resident");

  const needsItr2 =
    !smallCapitalGains ||
    letOutOrMultiple ||
    totalIncome > ITR1_INCOME_CAP ||
    nonResident;

  if (needsItr2) {
    return { form: "ITR-2", reasons };
  }

  reasons.push("Resident, income within Rs 50L, salary / one house / other sources only");
  return { form: "ITR-1", reasons };
}
