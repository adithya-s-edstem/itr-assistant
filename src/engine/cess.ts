/** Health & Education Cess on (income tax + surcharge). */
export function computeCess(taxPlusSurcharge: number, cessRate: number): number {
  return Math.max(0, taxPlusSurcharge) * cessRate;
}
