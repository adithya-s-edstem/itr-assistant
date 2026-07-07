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
   * Per-section statutory caps for the Chapter VI-A deductions that carry a fixed
   * ceiling (80C, 80CCD(1B)). Present only where Chapter VI-A applies (old regime).
   * The ITR JSON mapper reads these to itemise the engine's allowed deduction total
   * into the per-section `DeductUndChapVIA` breakup the portal expects — rates/caps
   * stay in config, never inlined in the mapper.
   */
  chapterVIACaps?: { s80C: number; s80CCD1B: number };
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
