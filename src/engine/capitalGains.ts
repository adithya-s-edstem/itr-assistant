import type { CapitalGainsConfig } from "../config/types";
import type { CapitalGainEntry } from "../model/return";

export interface CapitalGainsResult {
  /** Net capital gains included in total income (after the 112A exemption). */
  taxableGains: number;
  /** Tax on special-rate capital gains. */
  tax: number;
  breakdown: {
    stcg111A: number;
    ltcg112A: number;
    ltcg112: number;
  };
}

/** True if the transfer happened on or after the FY 2024-25 rate-change date. */
function isPost(saleDate: string, changeDate: string): boolean {
  return saleDate >= changeDate;
}

/** A taxable slice of special-rate gains: its owning section, amount and rate. */
type TaxableLot = {
  section: "111A" | "112A" | "112";
  amount: number;
  rate: number;
};

/**
 * Compute tax on capital gains, splitting each lot by transfer date across the
 * 23-Jul-2024 rate change.
 *
 * Simplifications (documented, refine as needed):
 *  - Losses are netted within a section+rate bucket only; a negative bucket is
 *    floored at 0 (inter-head/inter-year set-off and carry-forward not modelled).
 *  - The 112A annual exemption uses the post-change value and is set off against
 *    post-change gains first (higher rate), then pre-change gains.
 *
 * `basicExemptionRemaining` is the resident's unused basic-exemption band (the
 * amount by which the basic exemption exceeds slab-rate income). Per the provisos
 * to §111A(1), §112(2) and §112A(4), a resident individual may set this shortfall
 * against special-rate capital gains before the special rate is applied. The
 * caller passes 0 for non-residents (who get no such adjustment) and for anyone
 * whose slab-rate income already exhausts the basic exemption. It reduces the
 * TAX only — the shortfall is a nil-rate band, not a deduction, so `taxableGains`
 * (which feeds total income, and hence the surcharge/rebate thresholds) is left
 * at its full value. The band is applied to the highest-taxed gains first, which
 * is the allocation most beneficial to the taxpayer.
 */
export function computeCapitalGains(
  entries: CapitalGainEntry[],
  cfg: CapitalGainsConfig,
  basicExemptionRemaining = 0,
): CapitalGainsResult {
  const bucket = { pre: 0, post: 0 };
  const buckets = {
    "111A": { ...bucket },
    "112A": { ...bucket },
    "112": { ...bucket },
  };

  for (const e of entries) {
    const key = isPost(e.saleDate, cfg.rateChangeDate) ? "post" : "pre";
    buckets[e.section][key] += e.gain;
  }

  // LTCG 112A (listed equity) carries a single annual exemption, set off against
  // post-change gains first (higher rate), then pre-change gains.
  const post112A = Math.max(0, buckets["112A"].post);
  const pre112A = Math.max(0, buckets["112A"].pre);
  const exemption = cfg.ltcg112A.post.exemption;
  const exemptFromPost = Math.min(post112A, exemption);
  const exemptFromPre = Math.min(pre112A, exemption - exemptFromPost);

  // Every taxable slice of special-rate gain (after the 112A annual exemption),
  // each tagged with the rate it attracts. Loss-making buckets floor at 0.
  const lots: TaxableLot[] = [
    { section: "111A", amount: Math.max(0, buckets["111A"].pre), rate: cfg.stcg111A.pre },
    { section: "111A", amount: Math.max(0, buckets["111A"].post), rate: cfg.stcg111A.post },
    { section: "112", amount: Math.max(0, buckets["112"].pre), rate: cfg.ltcg112.pre },
    { section: "112", amount: Math.max(0, buckets["112"].post), rate: cfg.ltcg112.post },
    { section: "112A", amount: pre112A - exemptFromPre, rate: cfg.ltcg112A.pre.rate },
    { section: "112A", amount: post112A - exemptFromPost, rate: cfg.ltcg112A.post.rate },
  ];

  const taxableGains = lots.reduce((sum, lot) => sum + lot.amount, 0);

  // Apply the unused basic-exemption band against the highest-rate lots first.
  let remaining = Math.max(0, basicExemptionRemaining);
  const sectionTax = { "111A": 0, "112A": 0, "112": 0 };
  for (const lot of [...lots].sort((a, b) => b.rate - a.rate)) {
    const sheltered = Math.min(lot.amount, remaining);
    remaining -= sheltered;
    sectionTax[lot.section] += (lot.amount - sheltered) * lot.rate;
  }

  return {
    taxableGains,
    tax: sectionTax["111A"] + sectionTax["112A"] + sectionTax["112"],
    breakdown: {
      stcg111A: sectionTax["111A"],
      ltcg112A: sectionTax["112A"],
      ltcg112: sectionTax["112"],
    },
  };
}
