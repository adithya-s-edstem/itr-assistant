import type { CapitalGainsResult } from "./capitalGains";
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
 * The tax valued at the crossed threshold includes ALL the special-rate
 * capital-gains tax (111A + 112A + 112), because that tax is present regardless
 * of the normal-income level; its surcharge at the threshold uses the SAME
 * two-pool split, at the band just below the threshold. `normalTaxAfterRebate` is
 * the slab tax after 87A rebate at the actual income; `slabTaxAt` returns the slab
 * tax at any income. The slab tax at the crossed threshold is valued on
 * `min(taxableNormal, threshold)`, NOT on the full threshold: when capital gains
 * (not slab income) are what pushes total income across the threshold, the
 * taxpayer's actual slab income is below the threshold, so charging slab tax on
 * the whole threshold would invent phantom slab tax and wrongly deny marginal
 * relief. Returned value is the net surcharge after relief.
 */
export function computeSurcharge(
  normalTaxAfterRebate: number,
  taxableNormal: number,
  cgBreakdown: CapitalGainsResult["breakdown"],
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

  // Normal tax at the threshold, valued on the taxpayer's actual slab income
  // capped at the threshold (see the doc comment — when CG crosses the threshold,
  // slab income is below it and slabTaxAt(threshold) would be phantom tax), plus
  // the LTCG-112 tax, which is present regardless of the normal-income level.
  const normalPoolAtThreshold =
    slabTaxAt(Math.min(taxableNormal, threshold)) + cgBreakdown.ltcg112;
  const surchargeAtThreshold =
    normalPoolAtThreshold * lowerNormalRate + cappedCgTax * lowerCappedRate;
  const taxAtThreshold = normalPoolAtThreshold + cappedCgTax;
  const totalAtThreshold = taxAtThreshold + surchargeAtThreshold;

  const relief = taxActual + grossSurcharge - (totalAtThreshold + excessIncome);
  return relief > 0 ? grossSurcharge - relief : grossSurcharge;
}
