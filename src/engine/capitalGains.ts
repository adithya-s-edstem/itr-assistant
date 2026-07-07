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

/**
 * Compute tax on capital gains, splitting each lot by transfer date across the
 * 23-Jul-2024 rate change.
 *
 * Simplifications (documented, refine as needed):
 *  - Losses are netted within a section+rate bucket only; a negative bucket is
 *    floored at 0 (inter-head/inter-year set-off and carry-forward not modelled).
 *  - The 112A annual exemption uses the post-change value and is set off against
 *    post-change gains first (higher rate), then pre-change gains.
 */
export function computeCapitalGains(
  entries: CapitalGainEntry[],
  cfg: CapitalGainsConfig,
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

  // STCG 111A
  const stcg111ATaxable =
    Math.max(0, buckets["111A"].pre) + Math.max(0, buckets["111A"].post);
  const stcg111ATax =
    Math.max(0, buckets["111A"].pre) * cfg.stcg111A.pre +
    Math.max(0, buckets["111A"].post) * cfg.stcg111A.post;

  // LTCG 112 (other assets)
  const ltcg112Taxable =
    Math.max(0, buckets["112"].pre) + Math.max(0, buckets["112"].post);
  const ltcg112Tax =
    Math.max(0, buckets["112"].pre) * cfg.ltcg112.pre +
    Math.max(0, buckets["112"].post) * cfg.ltcg112.post;

  // LTCG 112A (listed equity) with a single annual exemption.
  const post112A = Math.max(0, buckets["112A"].post);
  const pre112A = Math.max(0, buckets["112A"].pre);
  const exemption = cfg.ltcg112A.post.exemption;
  const exemptFromPost = Math.min(post112A, exemption);
  const exemptFromPre = Math.min(pre112A, exemption - exemptFromPost);
  const taxablePost112A = post112A - exemptFromPost;
  const taxablePre112A = pre112A - exemptFromPre;
  const ltcg112ATaxable = taxablePost112A + taxablePre112A;
  const ltcg112ATax =
    taxablePost112A * cfg.ltcg112A.post.rate + taxablePre112A * cfg.ltcg112A.pre.rate;

  return {
    taxableGains: stcg111ATaxable + ltcg112ATaxable + ltcg112Taxable,
    tax: stcg111ATax + ltcg112ATax + ltcg112Tax,
    breakdown: {
      stcg111A: stcg111ATax,
      ltcg112A: ltcg112ATax,
      ltcg112: ltcg112Tax,
    },
  };
}
