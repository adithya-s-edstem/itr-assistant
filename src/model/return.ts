import type { AssessmentYear } from "../config/types";

/**
 * The taxpayer's return input — a plain, serializable data model captured by the
 * UI wizard and consumed by the tax engine and ITR JSON mappers.
 *
 * All amounts are in whole INR.
 */

export type ResidentialStatus = "RES" | "RNOR" | "NRI";

export interface PersonalInfo {
  pan: string;
  name: string;
  dateOfBirth: string; // yyyy-mm-dd
  residentialStatus: ResidentialStatus;
  email: string;
  mobile: string;
  address: string;
}

export interface SalaryIncome {
  /** Gross salary (Section 17(1) + perquisites + profits in lieu). */
  grossSalary: number;
  /** Exempt allowances (HRA, LTA etc.) already excluded from taxable salary. */
  exemptAllowances: number;
  /** Professional tax paid (Section 16(iii)), old regime only. */
  professionalTax: number;
  /**
   * Salary for the year = basic + dearness allowance (DA). Not an extra income
   * figure — it is the base for the Section 80CCD(2) cap only (the employer-NPS
   * deduction is limited to a percentage of basic + DA).
   */
  basicSalary: number;
}

export interface HouseProperty {
  /** "SOP" self-occupied, "LOP" let-out. */
  type: "SOP" | "LOP";
  /** Annual rent received (LOP only). */
  annualRent: number;
  /** Municipal taxes paid (LOP only). */
  municipalTaxes: number;
  /** Interest paid on housing loan (Section 24(b)). */
  homeLoanInterest: number;
}

/** One capital-gains lot. `saleDate` decides pre/post 23-Jul-2024 rate. */
export interface CapitalGainEntry {
  id: string;
  /** Which special-rate section applies. */
  section: "111A" | "112A" | "112";
  /** Net gain (sale consideration minus cost / indexed cost). Can be negative. */
  gain: number;
  /** Date of transfer (yyyy-mm-dd). */
  saleDate: string;
  label?: string;
}

export interface BusinessIncome {
  /** Net profit from business/profession (P&L), non-presumptive. */
  netProfit: number;
  /** Presumptive income declared under 44AD/44ADA (0 if not presumptive). */
  presumptiveIncome: number;
  isPresumptive: boolean;
}

export interface OtherSourcesIncome {
  savingsInterest: number;
  fixedDepositInterest: number;
  dividends: number;
  other: number;
}

/**
 * Chapter VI-A deductions. Most apply only under the old regime, but `s80CCD2`
 * (employer's NPS contribution) is allowed under BOTH regimes — see the engine.
 */
export interface Deductions {
  s80C: number; // capped at 1,50,000
  s80CCD1B: number; // NPS self-contribution, capped at 50,000
  s80CCD2: number; // employer's NPS contribution; capped at % of salary, BOTH regimes
  s80D: number; // medical insurance
  s80TTA: number; // savings interest, capped at 10,000 (non-seniors)
  s80TTB: number; // all interest, resident senior citizens, capped at 50,000
  s80G: number; // donations
  other: number;
}

export interface TaxesPaid {
  tdsSalary: number;
  tdsOther: number;
  advanceTax: number;
  selfAssessmentTax: number;
}

/**
 * Capital losses brought forward from earlier years' returns. Under §74 a
 * short-term capital loss can be set off against any capital gain (short- or
 * long-term) and a long-term capital loss against long-term gains only; either
 * may be carried forward for up to eight assessment years. Whole INR, stored as
 * positive amounts. (The eight-year expiry is not tracked per vintage — see the
 * engine's carry-forward note.)
 */
export interface CapitalLossCarryForward {
  /** Brought-forward short-term capital loss (sets off against any capital gain). */
  shortTerm: number;
  /** Brought-forward long-term capital loss (sets off against long-term gains only). */
  longTerm: number;
}

export interface TaxReturn {
  assessmentYear: AssessmentYear;
  personal: PersonalInfo;
  salary: SalaryIncome;
  houseProperties: HouseProperty[];
  capitalGains: CapitalGainEntry[];
  /** Capital losses carried forward from prior years, set off before rates apply. */
  broughtForwardCapitalLosses: CapitalLossCarryForward;
  business: BusinessIncome;
  otherSources: OtherSourcesIncome;
  deductions: Deductions;
  taxesPaid: TaxesPaid;
}

/** A blank return for a given AY — used to seed the store. */
export function emptyReturn(assessmentYear: AssessmentYear): TaxReturn {
  return {
    assessmentYear,
    personal: {
      pan: "",
      name: "",
      dateOfBirth: "",
      residentialStatus: "RES",
      email: "",
      mobile: "",
      address: "",
    },
    salary: { grossSalary: 0, exemptAllowances: 0, professionalTax: 0, basicSalary: 0 },
    houseProperties: [],
    capitalGains: [],
    broughtForwardCapitalLosses: { shortTerm: 0, longTerm: 0 },
    business: { netProfit: 0, presumptiveIncome: 0, isPresumptive: false },
    otherSources: {
      savingsInterest: 0,
      fixedDepositInterest: 0,
      dividends: 0,
      other: 0,
    },
    deductions: {
      s80C: 0,
      s80CCD1B: 0,
      s80CCD2: 0,
      s80D: 0,
      s80TTA: 0,
      s80TTB: 0,
      s80G: 0,
      other: 0,
    },
    taxesPaid: {
      tdsSalary: 0,
      tdsOther: 0,
      advanceTax: 0,
      selfAssessmentTax: 0,
    },
  };
}

/**
 * Backfill a persisted (possibly older) return with defaults for any top-level
 * field it lacks, so a return saved before a field was added — e.g.
 * `broughtForwardCapitalLosses` — rehydrates into a complete `TaxReturn` instead
 * of one with `undefined` holes. One level deep, matching the store's merge
 * strategy: persisted values win, missing keys fall back to `emptyReturn`.
 */
export function withReturnDefaults(persisted: Partial<TaxReturn> | undefined): TaxReturn {
  const ay = persisted?.assessmentYear ?? "2026-27";
  return { ...emptyReturn(ay), ...(persisted ?? {}) };
}
