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

/** A surcharge band applied on tax when total income exceeds a threshold. */
export interface SurchargeBand {
  /** Income strictly above this amount attracts `rate`. */
  incomeAbove: number;
  /** Surcharge rate as a fraction of tax (e.g. 0.10 = 10%). */
  rate: number;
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
  /** Standard deduction against salary income. */
  standardDeduction: number;
  rebate: RebateConfig;
  surchargeBands: SurchargeBand[];
  /** Max surcharge rate cap (new regime caps at 25%). null = no special cap. */
  surchargeCap: number | null;
  /** Whether Chapter VI-A deductions (80C etc.) are allowed in this regime. */
  allowsChapterVIA: boolean;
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
