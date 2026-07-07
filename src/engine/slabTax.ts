import type { Slab } from "../config/types";

/**
 * Compute income tax on `income` by applying marginal slab rates.
 * Slabs must be ordered ascending; the final slab has `upTo === null`.
 */
export function slabTax(income: number, slabs: Slab[]): number {
  if (income <= 0) return 0;
  let tax = 0;
  let lower = 0;
  for (const slab of slabs) {
    const upper = slab.upTo ?? Infinity;
    if (income > lower) {
      const taxableInSlab = Math.min(income, upper) - lower;
      tax += taxableInSlab * slab.rate;
    }
    lower = upper;
    if (income <= upper) break;
  }
  return tax;
}
