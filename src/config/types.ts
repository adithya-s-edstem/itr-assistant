/**
 * Data-driven tax configuration. One object per Assessment Year, per regime.
 * The engine reads these values and never hardcodes rates itself.
 *
 * All monetary values are in Indian Rupees (INR), whole rupees unless noted.
 */

export type AssessmentYear = "2025-26" | "2026-27";
export type Regime = "old" | "new";

/** A single income-tax slab. `upTo === null` means "and above" (top slab). */
export interface Slab {
  /** Upper bound of this slab (inclusive), or null for the open-ended top slab. */
  upTo: number | null;
  /** Marginal rate applied within this slab, as a fraction (e.g. 0.05 = 5%). */
  rate: number;
}

/**
 * An age-banded slab override. Old-regime basic exemption rises with age:
 * senior citizens and super-seniors get a higher nil band. A taxpayer whose age
 * (at the end of the financial year) is at least `minAge` uses `slabs` instead
 * of the regime's default `slabs`.
 */
export interface AgeSlabs {
  /** Minimum age (completed years) to qualify for this slab set. */
  minAge: number;
  /** Slabs to apply for taxpayers meeting `minAge`. */
  slabs: Slab[];
}

/** A surcharge band applied on tax when total income exceeds a threshold. */
export interface SurchargeBand {
  /** Income strictly above this amount attracts `rate`. */
  incomeAbove: number;
  /** Surcharge rate as a fraction of tax (e.g. 0.10 = 10%). */
  rate: number;
}

/**
 * Interest-income deduction limits (Chapter VI-A, old regime). 80TTA and 80TTB
 * are mutually exclusive: a resident senior citizen (age ≥ `s80TTB.minAge`)
 * deducts up to `s80TTB.cap` against *all* interest income (savings + deposits);
 * everyone else deducts up to `s80TTA` against savings-bank interest only.
 */
export interface InterestDeductionConfig {
  /** 80TTA cap — savings-bank interest, taxpayers below the senior age. */
  s80TTA: number;
  /** 80TTB — all interest for resident senior citizens, with the qualifying age. */
  s80TTB: { cap: number; minAge: number };
}

/**
 * Per-section statutory caps for the Chapter VI-A deductions that carry a fixed
 * ceiling. Present only where Chapter VI-A applies (old regime). The engine reads
 * these to cap each component before summing; the ITR JSON mapper reads `s80C` /
 * `s80CCD1B` to itemise the allowed deduction total into the per-section breakup
 * the portal expects — caps stay in config, never inlined.
 */
export interface ChapterVIACapsConfig {
  /** 80C aggregate cap. */
  s80C: number;
  /** 80CCD(1B) additional self-NPS cap. */
  s80CCD1B: number;
  /**
   * 80D health-insurance cap. The statutory limit rises with age: the higher
   * `senior` limit applies from age `seniorMinAge`, otherwise `self` applies.
   *
   * Simplification: the model carries a single 80D figure with no self-vs-parents
   * split, so we cap by the *taxpayer's own* age band only. The separate parents'
   * bucket (and its own senior uplift) and the ₹5,000 preventive-health-checkup
   * sub-limit are not modelled. Unlike 80TTB, the senior 80D limit is not
   * residency-gated, so age alone selects the band.
   */
  s80D: { self: number; senior: number; seniorMinAge: number };
  /**
   * 80G donations cap. The deductible amount is limited to `qualifyingLimitRate`
   * of the taxpayer's gross total income (the §80G(4) aggregate qualifying limit).
   *
   * Simplification: the model carries a single 80G amount with no donee category,
   * so the 50%-vs-100% deduction-rate split and the "donations without a
   * qualifying limit" donee class (e.g. PM National Relief Fund, 100% and
   * uncapped) are not modelled. We apply only the aggregate qualifying-limit
   * ceiling, using gross total income (before Chapter VI-A) as a proxy for the
   * statutory "adjusted gross total income". This prevents unbounded over-claims
   * without wrongly halving legitimate 100%-category donations.
   */
  s80G: { qualifyingLimitRate: number };
}

/** Section 87A rebate parameters. */
export interface RebateConfig {
  /** Max total income (after deductions) eligible for rebate. */
  totalIncomeLimit: number;
  /** Maximum rebate amount. */
  maxRebate: number;
}

/** Capital-gains rates. Equity rules changed on 23-Jul-2024, hence pre/post. */
export interface CapitalGainsConfig {
  /** Cutoff date for the FY 2024-25 rate change (ISO yyyy-mm-dd). */
  rateChangeDate: string;
  /** STCG u/s 111A (listed equity/equity MF, STT paid). */
  stcg111A: { pre: number; post: number };
  /** LTCG u/s 112A (listed equity/equity MF). */
  ltcg112A: {
    pre: { rate: number; exemption: number };
    post: { rate: number; exemption: number };
  };
  /** LTCG u/s 112 (other assets: property, unlisted, debt, gold). */
  ltcg112: { pre: number; post: number };
}

/** Full configuration for one regime within one assessment year. */
export interface RegimeConfig {
  slabs: Slab[];
  /**
   * Age-banded slab overrides, ordered ascending by `minAge`. Used by the old
   * regime to give senior (age ≥ 60) and super-senior (age ≥ 80) citizens a
   * higher basic exemption. Omitted where age makes no difference (new regime).
   */
  seniorSlabs?: AgeSlabs[];
  /** Standard deduction against salary income. */
  standardDeduction: number;
  rebate: RebateConfig;
  surchargeBands: SurchargeBand[];
  /** Max surcharge rate cap (new regime caps at 25%). null = no special cap. */
  surchargeCap: number | null;
  /**
   * Separate statutory cap on the surcharge attributable to STCG u/s 111A and
   * LTCG u/s 112A (listed equity), as a fraction (0.15 = 15%). Applies under BOTH
   * regimes regardless of `surchargeCap`. The surcharge on all other tax (normal
   * slab tax + LTCG u/s 112 on other assets) is unaffected by this cap. See
   * `computeSurcharge`.
   */
  cgSurchargeCap: number;
  /** Whether Chapter VI-A deductions (80C etc.) are allowed in this regime. */
  allowsChapterVIA: boolean;
  /**
   * Section 80CCD(2) cap for the employer's NPS contribution, as a fraction of
   * salary (basic + DA). Unlike the rest of Chapter VI-A this deduction is allowed
   * under BOTH regimes, so it is present here for each regime rather than gated by
   * `allowsChapterVIA`. The new regime allows 14% for all employees (Finance Act
   * 2024); the old regime allows 10% for non-government employees. (The higher 14%
   * old-regime rate available to central/state-government employees is not
   * separately modelled — employer type is not captured.)
   */
  s80CCD2Rate: number;
  /**
   * 80TTA/80TTB interest-deduction limits. Present only where Chapter VI-A
   * applies (old regime); omitted for the new regime.
   */
  interestDeduction?: InterestDeductionConfig;
  /**
   * Per-section statutory caps for the fixed-ceiling Chapter VI-A deductions
   * (80C, 80CCD(1B), 80D, 80G). Present only where Chapter VI-A applies (old
   * regime). See `ChapterVIACapsConfig`.
   */
  chapterVIACaps?: ChapterVIACapsConfig;
}

/** Top-level config for an assessment year. */
export interface TaxConfig {
  assessmentYear: AssessmentYear;
  /** Financial year the AY assesses, e.g. "2025-26" for AY 2026-27. */
  financialYear: string;
  /** Health & Education Cess rate on (tax + surcharge). */
  cessRate: number;
  old: RegimeConfig;
  new: RegimeConfig;
  capitalGains: CapitalGainsConfig;
}
