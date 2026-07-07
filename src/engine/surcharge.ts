import type { CapitalGainsResult, SpecialRateLot } from "./capitalGains";
import type { RegimeConfig, SurchargeBand } from "../config/types";

/** Highest surcharge rate whose income threshold is crossed, honoring the cap. */
export function surchargeRate(
  totalIncome: number,
  bands: SurchargeBand[],
  cap: number | null,
): number {
  let rate = 0;
  for (const band of bands) {
    if (totalIncome > band.incomeAbove) rate = band.rate;
  }
  return cap !== null ? Math.min(rate, cap) : rate;
}

/**
 * Surcharge on income tax, with marginal relief.
 *
 * The taxed base is split into two pools that carry different surcharge caps:
 *
 *  - **cappedPool** — the tax on STCG u/s 111A + LTCG u/s 112A (listed equity).
 *    A statutory proviso caps the surcharge on this tax at `cgSurchargeCap` (15%)
 *    under BOTH regimes, so its rate is `min(bandRate, cgSurchargeCap)`.
 *  - **normalPool** — normal slab tax (after 87A rebate) + LTCG u/s 112 tax on
 *    other assets. This follows the normal bands and the whole-return
 *    `surchargeCap` (25% in the new regime), so its rate is
 *    `min(bandRate, surchargeCap ?? bandRate)`. Note LTCG u/s 112 gets NO 15% cap.
 *
 * Gross surcharge = normalPool·normalRate + cappedPool·cappedRate.
 *
 * Marginal relief (official formula): the extra (tax + surcharge) caused by
 * crossing a threshold must not exceed the income earned beyond that threshold:
 *
 *   relief = (taxActual + surcharge) - (taxAtThreshold + (income - threshold))
 *
 * The tax valued at the crossed threshold reflects a taxpayer whose total income
 * is *exactly* the threshold, so both the slab income and the capital gains are
 * peeled back to what fits under it:
 *
 *  - Slab tax is valued on `min(taxableNormal, threshold)`, NOT on the full
 *    threshold: when capital gains (not slab income) push total income across the
 *    threshold, the taxpayer's actual slab income is below it, so charging slab tax
 *    on the whole threshold would invent phantom slab tax and wrongly deny relief.
 *  - Capital-gains tax is peeled by the CG income that sits *above* the threshold
 *    (`totalCg - min(totalCg, threshold - taxableNormal)`), valued at the marginal
 *    CG rate — highest-rate lots first, matching the set-off convention and most
 *    beneficial to the taxpayer. Without this, the full CG tax cancels between the
 *    actual tax and the threshold baseline, so the incremental tax on the
 *    above-threshold CG is never credited and the surcharge is over-charged (#48).
 *
 * The surcharge at the threshold uses the SAME two-pool split (capped 111A/112A vs.
 * normal slab + 112) at the band just below the threshold, on the peeled figures.
 * `normalTaxAfterRebate` is the slab tax after 87A rebate at the actual income;
 * `slabTaxAt` returns the slab tax at any income. Returned value is the net
 * surcharge after relief.
 */
export function computeSurcharge(
  normalTaxAfterRebate: number,
  taxableNormal: number,
  cgBreakdown: CapitalGainsResult["breakdown"],
  cgLots: SpecialRateLot[],
  totalIncome: number,
  cfg: RegimeConfig,
  slabTaxAt: (income: number) => number,
): number {
  // The raw band rate (uncapped) crossed by the actual income. If none is
  // crossed, no surcharge applies to any pool.
  const bandRate = surchargeRate(totalIncome, cfg.surchargeBands, null);
  if (bandRate === 0) return 0;

  // Cap-eligible CG tax (111A + 112A) vs. tax that follows the normal bands
  // (normal slab tax after rebate + LTCG 112 on other assets).
  const cappedCgTax = cgBreakdown.stcg111A + cgBreakdown.ltcg112A;
  const normalPool = normalTaxAfterRebate + cgBreakdown.ltcg112;

  const normalRate = surchargeRate(totalIncome, cfg.surchargeBands, cfg.surchargeCap);
  const cappedRate = surchargeRate(totalIncome, cfg.surchargeBands, cfg.cgSurchargeCap);

  const grossSurcharge = normalPool * normalRate + cappedCgTax * cappedRate;

  // Actual tax before surcharge = normal pool + capped CG tax (all special-rate
  // CG tax is included, matching the threshold baseline below).
  const taxActual = normalPool + cappedCgTax;

  // Threshold just crossed (highest band below the actual income).
  const crossed = cfg.surchargeBands
    .filter((b) => totalIncome > b.incomeAbove)
    .sort((a, b) => b.incomeAbove - a.incomeAbove)[0];
  if (!crossed) return grossSurcharge;

  const threshold = crossed.incomeAbove;
  const excessIncome = totalIncome - threshold;

  // Surcharge assessed at the threshold: same two-pool split, at the band just
  // below the threshold.
  const lowerBands = cfg.surchargeBands.filter((b) => b.incomeAbove < threshold);
  const lowerNormalRate = surchargeRate(threshold, lowerBands, cfg.surchargeCap);
  const lowerCappedRate = surchargeRate(threshold, lowerBands, cfg.cgSurchargeCap);

  // Peel the CG that sits above the threshold back off the baseline so it reflects
  // a taxpayer at exactly the threshold. Slab income fills the bottom of total
  // income; CG stacks on top. The CG that fits under the threshold is the room left
  // by the (capped) slab income; anything beyond it is peeled, highest-rate lots
  // first (most beneficial to the taxpayer, matching the set-off convention). The
  // basic-exemption band is a nil-rate slab at the bottom, so it cancels between the
  // actual and threshold baselines — the peeled top slice is at the lot's full rate.
  const cgRoomUnderThreshold = Math.max(0, threshold - taxableNormal);
  const totalCgIncome = cgLots.reduce((sum, lot) => sum + lot.income, 0);
  let toPeel = totalCgIncome - Math.min(totalCgIncome, cgRoomUnderThreshold);
  let peeledCappedTax = 0;
  let peeledNormalCgTax = 0;
  for (const lot of [...cgLots].sort((a, b) => b.rate - a.rate)) {
    if (toPeel <= 0) break;
    const slice = Math.min(lot.income, toPeel);
    toPeel -= slice;
    if (lot.capped) peeledCappedTax += slice * lot.rate;
    else peeledNormalCgTax += slice * lot.rate;
  }
  const cappedCgTaxAtThreshold = Math.max(0, cappedCgTax - peeledCappedTax);
  const ltcg112AtThreshold = Math.max(0, cgBreakdown.ltcg112 - peeledNormalCgTax);

  // Normal tax at the threshold, valued on the taxpayer's actual slab income
  // capped at the threshold (see the doc comment — when CG crosses the threshold,
  // slab income is below it and slabTaxAt(threshold) would be phantom tax), plus
  // the LTCG-112 tax that survives the peel-back above.
  const normalPoolAtThreshold =
    slabTaxAt(Math.min(taxableNormal, threshold)) + ltcg112AtThreshold;
  const surchargeAtThreshold =
    normalPoolAtThreshold * lowerNormalRate + cappedCgTaxAtThreshold * lowerCappedRate;
  const taxAtThreshold = normalPoolAtThreshold + cappedCgTaxAtThreshold;
  const totalAtThreshold = taxAtThreshold + surchargeAtThreshold;

  const relief = taxActual + grossSurcharge - (totalAtThreshold + excessIncome);
  return relief > 0 ? grossSurcharge - relief : grossSurcharge;
}
