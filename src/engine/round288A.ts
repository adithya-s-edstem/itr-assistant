/**
 * Section 288A: the *total income* is rounded off to the nearest multiple of
 * ten rupees before tax is computed. Any part of a rupee (paise) is ignored,
 * and if the last figure of the amount is five or more it is rounded up to the
 * next multiple of ten, otherwise down to the previous multiple of ten.
 *
 * This is distinct from Section 288B (see `roundToTen` in `computeReturn.ts`),
 * which rounds the *final tax liability* to the nearest ten. §288A rounds the
 * income base *before* the slab / special rates are applied; §288B rounds the
 * tax *after* everything.
 *
 * Amounts in this codebase are already whole rupees, so only the ten-rupee
 * rounding applies here. Rounding is "half up": `Math.round` sends x.5 towards
 * +Infinity for positive values, matching the statutory "five or more → up".
 */
export function roundIncome288A(income: number): number {
  if (income <= 0) return 0;
  return Math.round(income / 10) * 10;
}
