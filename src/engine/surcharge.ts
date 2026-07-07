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
 * Marginal relief (official formula): the extra (tax + surcharge) caused by
 * crossing a threshold must not exceed the income earned beyond that threshold.
 *
 *   relief = (taxActual + surcharge) - (taxAtThreshold + (income - threshold))
 *
 * `taxAfterRebate` is normal-income tax + special-rate tax after 87A rebate at the
 * actual income. `taxBeforeSurchargeAt` returns the comparable tax at any income
 * (used to value the tax at the crossed threshold). Returned value is the net
 * surcharge after relief.
 *
 * NOTE (known simplification): surcharge on STCG u/s 111A and LTCG u/s 112A is
 * separately capped at 15%. That CG-specific cap is not yet modelled here; only the
 * whole-return new-regime 25% cap is applied. Refine when high-income CG cases arise.
 */
export function computeSurcharge(
  taxAfterRebate: number,
  totalIncome: number,
  cfg: RegimeConfig,
  taxBeforeSurchargeAt: (income: number) => number,
): number {
  const rate = surchargeRate(totalIncome, cfg.surchargeBands, cfg.surchargeCap);
  if (rate === 0) return 0;

  const surcharge = taxAfterRebate * rate;

  // Threshold just crossed (highest one below the actual income).
  const crossed = cfg.surchargeBands
    .filter((b) => totalIncome > b.incomeAbove)
    .sort((a, b) => b.incomeAbove - a.incomeAbove)[0];
  if (!crossed) return surcharge;

  const threshold = crossed.incomeAbove;
  const excessIncome = totalIncome - threshold;

  // Tax + surcharge assessed at the threshold (surcharge at the band just below).
  const taxAtThreshold = taxBeforeSurchargeAt(threshold);
  const lowerRate = surchargeRate(
    threshold,
    cfg.surchargeBands.filter((b) => b.incomeAbove < threshold),
    cfg.surchargeCap,
  );
  const totalAtThreshold = taxAtThreshold * (1 + lowerRate);

  const relief = taxAfterRebate + surcharge - (totalAtThreshold + excessIncome);
  return relief > 0 ? surcharge - relief : surcharge;
}
