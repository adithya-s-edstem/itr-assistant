import type { AgeSlabs, RegimeConfig, Slab } from "../config/types";

/**
 * Age derivation, kept pure and framework-free like the rest of the engine.
 *
 * A taxpayer's age for slab purposes is measured at the end of the financial
 * year (31 March). Under the old regime this decides the basic-exemption band:
 * senior citizens (age ≥ 60) and super-seniors (age ≥ 80) get a higher nil band.
 */

/** Completed years of age on `onDate`. Both dates are ISO `yyyy-mm-dd`. */
export function ageOn(dateOfBirth: string, onDate: string): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ry, rm, rd] = onDate.split("-").map(Number);
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) age--;
  return age;
}

/**
 * Last day of a financial year written as "YYYY-YY" (e.g. "2024-25") → the ISO
 * date of the following 31 March ("2025-03-31").
 */
export function financialYearEnd(financialYear: string): string {
  const startYear = Number(financialYear.split("-")[0]);
  return `${startYear + 1}-03-31`;
}

/**
 * Age at the end of the given financial year, or `null` when the date of birth
 * is missing/malformed (blank return) — callers then fall back to default slabs.
 */
export function ageAtFinancialYearEnd(
  dateOfBirth: string,
  financialYear: string,
): number | null {
  if (!dateOfBirth || dateOfBirth.split("-").length !== 3) return null;
  return ageOn(dateOfBirth, financialYearEnd(financialYear));
}

/**
 * Pick the slab set for a taxpayer of the given age: the highest-`minAge`
 * `seniorSlabs` band they qualify for, else the regime's default `slabs`.
 * A `null` age (unknown DOB) always uses the default slabs.
 */
export function slabsForAge(
  regimeCfg: RegimeConfig,
  age: number | null,
): Slab[] {
  if (age === null || !regimeCfg.seniorSlabs) return regimeCfg.slabs;
  let chosen = regimeCfg.slabs;
  let bestMinAge = -1;
  for (const band of regimeCfg.seniorSlabs as AgeSlabs[]) {
    if (age >= band.minAge && band.minAge > bestMinAge) {
      chosen = band.slabs;
      bestMinAge = band.minAge;
    }
  }
  return chosen;
}
