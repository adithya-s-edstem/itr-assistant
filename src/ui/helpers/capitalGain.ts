import type { CapitalGainEntry } from "../../model/return";

/**
 * Capital-gains helper — UI-only.
 *
 * Turns plain answers ("I sold shares", "bought for X, sold for Y", "held it
 * over a year") into the net gain and the correct special-rate section, so the
 * user never has to know the codes 111A / 112A / 112.
 */

export type AssetKind = "equity" | "other";

/** Net gain = what you sold it for − what you paid − selling costs. */
export function netGain(saleValue: number, purchaseValue: number, expenses = 0): number {
  return Math.round((saleValue || 0) - (purchaseValue || 0) - (expenses || 0));
}

/**
 * Long-term thresholds: listed equity becomes long-term after 12 months; other
 * assets (property, gold, unlisted) after 24 months.
 */
export function isLongTerm(kind: AssetKind, holdingMonths: number): boolean {
  const threshold = kind === "equity" ? 12 : 24;
  return holdingMonths > threshold;
}

/**
 * Map (asset kind, long-term?) to the special-rate section the engine handles.
 *  - equity short-term  -> 111A
 *  - equity long-term   -> 112A
 *  - other  long-term   -> 112
 * Short-term gains on non-equity assets are taxed at slab rates (not a special
 * section), so this returns null and the interview handles them as regular income.
 */
export function sectionFor(kind: AssetKind, longTerm: boolean): CapitalGainEntry["section"] | null {
  if (kind === "equity") return longTerm ? "112A" : "111A";
  return longTerm ? "112" : null;
}
