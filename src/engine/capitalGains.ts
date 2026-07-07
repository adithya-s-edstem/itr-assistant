import type { CapitalGainsConfig } from "../config/types";
import type { CapitalGainEntry, CapitalLossCarryForward } from "../model/return";

/**
 * A surviving special-rate gain slice (post set-off + 112A exemption), exposed for
 * the surcharge marginal-relief baseline. `income` is the taxable gain that feeds
 * total income; `rate` its special rate; `capped` whether it is subject to the 15%
 * CG surcharge cap (i.e. §111A / §112A, not §112). The basic-exemption band (a
 * nil-rate slab at the bottom of income) is NOT reflected here — it cancels between
 * the actual and threshold baselines, so the marginal (top) slice is at full rate.
 */
export interface SpecialRateLot {
  income: number;
  rate: number;
  capped: boolean;
}

export interface CapitalGainsResult {
  /** Net capital gains included in total income (after set-off + 112A exemption). */
  taxableGains: number;
  /** Tax on special-rate capital gains. */
  tax: number;
  breakdown: {
    stcg111A: number;
    ltcg112A: number;
    ltcg112: number;
  };
  /** Surviving special-rate gain slices, for the surcharge marginal-relief baseline. */
  specialRateLots: SpecialRateLot[];
  /**
   * Capital losses left unabsorbed after this year's set-off, to carry forward to
   * future years (whole INR, positive). `shortTerm` = §111A losses; `longTerm` =
   * §112/§112A losses. Includes any brought-forward loss that stayed unabsorbed.
   */
  carryForward: CapitalLossCarryForward;
}

/** True if the transfer happened on or after the FY 2024-25 rate-change date. */
function isPost(saleDate: string, changeDate: string): boolean {
  return saleDate >= changeDate;
}

/** A slice of special-rate gain: its owning section, remaining amount, rate and term. */
type Lot = {
  section: "111A" | "112A" | "112";
  amount: number;
  rate: number;
  /** True for long-term gains (§112, §112A); false for short-term (§111A). */
  long: boolean;
};

/**
 * Set off `loss` against the eligible gain `lots`, mutating their amounts in
 * place, and return the unabsorbed remainder. Eligible lots are consumed highest
 * marginal rate first — the allocation most beneficial to the taxpayer (the
 * statutory set-off provisions let the assessee choose the order).
 */
function setOff(lots: Lot[], loss: number, eligible: (lot: Lot) => boolean): number {
  let remaining = Math.max(0, loss);
  for (const lot of lots.filter(eligible).sort((a, b) => b.rate - a.rate)) {
    if (remaining <= 0) break;
    const absorbed = Math.min(lot.amount, remaining);
    lot.amount -= absorbed;
    remaining -= absorbed;
  }
  return remaining;
}

/**
 * Compute tax on capital gains, splitting each lot by transfer date across the
 * 23-Jul-2024 rate change.
 *
 * Loss set-off (§70/§74). Gains and losses are netted per section, then losses
 * are set off against gains: a long-term capital loss (§112/§112A) against
 * long-term gains only, a short-term capital loss (§111A) against any capital
 * gain. Current-year losses are set off first, then `broughtForwardLosses` from
 * prior years, each highest-rate-first. Any loss still unabsorbed is returned in
 * `carryForward` for future years. (The eight-year carry-forward window under §74
 * is not tracked per vintage — the caller re-supplies the running balance.)
 *
 * The 112A annual exemption uses the post-change value and is applied to the
 * 112A gains (post-change, higher rate, first) *before* losses are consumed, so
 * this free per-year allowance is never spent on gains a loss could have covered.
 *
 * `basicExemptionRemaining` is the resident's unused basic-exemption band (the
 * amount by which the basic exemption exceeds slab-rate income). Per the provisos
 * to §111A(1), §112(2) and §112A(4), a resident individual may set this shortfall
 * against special-rate capital gains before the special rate is applied. The
 * caller passes 0 for non-residents (who get no such adjustment) and for anyone
 * whose slab-rate income already exhausts the basic exemption. It reduces the
 * TAX only — the shortfall is a nil-rate band, not a deduction, so `taxableGains`
 * (which feeds total income, and hence the surcharge/rebate thresholds) is left
 * at its post-set-off value. The band is applied to the highest-taxed gains
 * first, which is the allocation most beneficial to the taxpayer.
 */
export function computeCapitalGains(
  entries: CapitalGainEntry[],
  cfg: CapitalGainsConfig,
  basicExemptionRemaining = 0,
  broughtForwardLosses: CapitalLossCarryForward = { shortTerm: 0, longTerm: 0 },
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

  // Net each section+date bucket. A positive net becomes a taxable gain lot; a
  // negative net feeds the current-year loss pool for its term (short = §111A,
  // long = §112/§112A). §112A's own losses pool as long-term like §112.
  const lots: Lot[] = [];
  let stcLoss = 0;
  let ltcLoss = 0;
  const classify = (
    section: Lot["section"],
    net: number,
    rate: number,
    long: boolean,
  ) => {
    if (net > 0) lots.push({ section, amount: net, rate, long });
    else if (net < 0) {
      if (long) ltcLoss += -net;
      else stcLoss += -net;
    }
  };
  classify("111A", buckets["111A"].pre, cfg.stcg111A.pre, false);
  classify("111A", buckets["111A"].post, cfg.stcg111A.post, false);
  classify("112", buckets["112"].pre, cfg.ltcg112.pre, true);
  classify("112", buckets["112"].post, cfg.ltcg112.post, true);
  classify("112A", buckets["112A"].pre, cfg.ltcg112A.pre.rate, true);
  classify("112A", buckets["112A"].post, cfg.ltcg112A.post.rate, true);

  // 112A annual exemption — applied to the 112A gain lots (highest rate, i.e.
  // post-change, first) before any loss is consumed.
  let exemption = cfg.ltcg112A.post.exemption;
  for (const lot of lots.filter((l) => l.section === "112A").sort((a, b) => b.rate - a.rate)) {
    const exempt = Math.min(lot.amount, exemption);
    lot.amount -= exempt;
    exemption -= exempt;
  }

  const isLong = (lot: Lot) => lot.long;
  const anyLot = () => true;

  // Set off current-year losses first (long against long-term gains only, short
  // against any gain), then the brought-forward losses under the same rules.
  const ltcUnabsorbed = setOff(lots, ltcLoss, isLong);
  const stcUnabsorbed = setOff(lots, stcLoss, anyLot);
  const bfLtcUnabsorbed = setOff(lots, broughtForwardLosses.longTerm, isLong);
  const bfStcUnabsorbed = setOff(lots, broughtForwardLosses.shortTerm, anyLot);

  // Net gains surviving set-off are the capital-gains income in total income.
  const taxableGains = lots.reduce((sum, lot) => sum + lot.amount, 0);

  // Apply the unused basic-exemption band against the highest-rate lots first.
  // This reduces the TAX only; taxableGains above already reflects total income.
  let band = Math.max(0, basicExemptionRemaining);
  const sectionTax = { "111A": 0, "112A": 0, "112": 0 };
  for (const lot of [...lots].sort((a, b) => b.rate - a.rate)) {
    const sheltered = Math.min(lot.amount, band);
    band -= sheltered;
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
    // Surviving gain lots (§112A exemption + set-off applied). §111A and §112A are
    // capped-pool (15% surcharge cap); §112 follows the normal pool.
    specialRateLots: lots
      .filter((lot) => lot.amount > 0)
      .map((lot) => ({
        income: lot.amount,
        rate: lot.rate,
        capped: lot.section !== "112",
      })),
    carryForward: {
      shortTerm: stcUnabsorbed + bfStcUnabsorbed,
      longTerm: ltcUnabsorbed + bfLtcUnabsorbed,
    },
  };
}
