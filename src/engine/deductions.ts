import type { Deductions, OtherSourcesIncome } from "../model/return";

/** Statutory caps for Chapter VI-A deductions modelled here. */
const CAP_80C = 150000;
const CAP_80CCD1B = 50000;
const CAP_80TTA = 10000;

/**
 * Total Chapter VI-A deductions (old regime only). Each component is capped at its
 * statutory limit. 80TTA is limited both by its cap and by the actual savings-bank
 * interest earned.
 */
export function totalChapterVIA(
  deductions: Deductions,
  otherSources: OtherSourcesIncome,
): number {
  const s80C = Math.min(deductions.s80C, CAP_80C);
  const s80CCD1B = Math.min(deductions.s80CCD1B, CAP_80CCD1B);
  const s80TTA = Math.min(deductions.s80TTA, CAP_80TTA, otherSources.savingsInterest);
  return s80C + s80CCD1B + s80TTA + deductions.s80D + deductions.s80G + deductions.other;
}
