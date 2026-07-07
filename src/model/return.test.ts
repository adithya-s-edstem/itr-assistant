import { describe, expect, it } from "vite-plus/test";
import { emptyReturn, withReturnDefaults, type TaxReturn } from "./return";

describe("withReturnDefaults — backfilling older persisted returns", () => {
  it("adds broughtForwardCapitalLosses when an older persisted return omits it", () => {
    // Simulate a return persisted before the field existed: take a fresh one and
    // strip the field, as IndexedDB rehydration would surface it.
    const legacy = emptyReturn("2025-26") as unknown as Record<string, unknown>;
    delete legacy.broughtForwardCapitalLosses;

    const hydrated = withReturnDefaults(legacy as unknown as Partial<TaxReturn>);
    expect(hydrated.broughtForwardCapitalLosses).toEqual({ shortTerm: 0, longTerm: 0 });
    // The assessment year (and other persisted fields) are preserved.
    expect(hydrated.assessmentYear).toBe("2025-26");
  });

  it("preserves a persisted broughtForwardCapitalLosses value", () => {
    const saved = emptyReturn("2025-26");
    saved.broughtForwardCapitalLosses = { shortTerm: 40000, longTerm: 90000 };
    const hydrated = withReturnDefaults(saved);
    expect(hydrated.broughtForwardCapitalLosses).toEqual({ shortTerm: 40000, longTerm: 90000 });
  });

  it("falls back to a blank return when nothing is persisted", () => {
    expect(withReturnDefaults(undefined)).toEqual(emptyReturn("2026-27"));
  });
});
