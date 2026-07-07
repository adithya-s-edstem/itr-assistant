/**
 * Interest / dividend aggregation helper — UI-only.
 *
 * People rarely have a single "interest" number; they have a few accounts. The
 * interview lets them add each account, and this sums them (ignoring blanks and
 * negatives) into the totals the model expects under `otherSources`.
 */
export function sumAmounts(values: Array<number | undefined | null>): number {
  return values.reduce<number>((total, v) => {
    const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
    return total + Math.max(0, n);
  }, 0);
}
