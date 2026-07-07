import type { RegimeConfig, Slab } from "../config/types";

/**
 * Age derivation, kept pure and framework-free like the rest of the engine.
 *
 * Under the old regime a taxpayer's age decides the basic-exemption band:
 * senior citizens (age ≥ 60) and super-seniors (age ≥ 80) get a higher nil band.
 * Age is measured as on the first day of the assessment year (1 April) — see
 * `ageForFinancialYear` for why that date, and note the higher exemption is
 * available only to *resident* individuals (enforced by the caller).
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
 * First day of the assessment year for a financial year written "YYYY-YY"
 * (e.g. "2024-25") → the following 1 April ("2025-04-01").
 */
export function assessmentYearStart(financialYear: string): string {
  const startYear = Number(financialYear.split("-")[0]);
  return `${startYear + 1}-04-01`;
}

/**
 * Age used for old-regime slab selection, or `null` when the date of birth is
 * missing/malformed (blank return) — callers then fall back to default slabs.
 *
 * Age is measured as on 1 April of the assessment year (the day after the
 * financial year ends). This captures everyone who attains the age at any time
 * during the previous year, and honours CBDT Circular 28/2016: a person born on
 * 1 April is deemed to attain that age on the preceding 31 March, so they are
 * already that age on 1 April.
 */
export function ageForFinancialYear(
  dateOfBirth: string,
  financialYear: string,
): number | null {
  if (!dateOfBirth || dateOfBirth.split("-").length !== 3) return null;
  return ageOn(dateOfBirth, assessmentYearStart(financialYear));
}

/**
 * Pick the slab set for a taxpayer of the given age: the highest-`minAge`
 * `seniorSlabs` band they qualify for, else the regime's default `slabs`.
 * A `null` age (unknown DOB) always uses the default slabs.
 */
export function slabsForAge(regimeCfg: RegimeConfig, age: number | null): Slab[] {
  if (age === null || !regimeCfg.seniorSlabs) return regimeCfg.slabs;
  let chosen = regimeCfg.slabs;
  let bestMinAge = -1;
  for (const band of regimeCfg.seniorSlabs) {
    if (age >= band.minAge && band.minAge > bestMinAge) {
      chosen = band.slabs;
      bestMinAge = band.minAge;
    }
  }
  return chosen;
}
