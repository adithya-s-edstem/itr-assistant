import { describe, expect, it } from "vitest";
import { computeCapitalGains } from "./capitalGains";
import { AY_2025_26 } from "../config/ay2025-26";
import type { CapitalGainEntry } from "../model/return";

const cg = AY_2025_26.capitalGains;

function entry(e: Partial<CapitalGainEntry> & Pick<CapitalGainEntry, "section" | "gain" | "saleDate">): CapitalGainEntry {
  return { id: "x", ...e };
}

describe("computeCapitalGains", () => {
  it("taxes STCG 111A at 15% pre-change and 20% post-change", () => {
    const r = computeCapitalGains(
      [
        entry({ section: "111A", gain: 100000, saleDate: "2024-06-01" }), // pre 15%
        entry({ section: "111A", gain: 100000, saleDate: "2024-08-01" }), // post 20%
      ],
      cg,
    );
    expect(r.tax).toBe(100000 * 0.15 + 100000 * 0.2);
  });

  it("applies the 1.25L 112A exemption against post-change gains first", () => {
    const r = computeCapitalGains(
      [entry({ section: "112A", gain: 325000, saleDate: "2024-09-01" })],
      cg,
    );
    // (325000 - 125000) @12.5% = 25000
    expect(r.tax).toBe(25000);
    expect(r.taxableGains).toBe(200000);
  });

  it("floors a loss-making bucket at zero (no negative tax)", () => {
    const r = computeCapitalGains(
      [entry({ section: "112", gain: -50000, saleDate: "2024-09-01" })],
      cg,
    );
    expect(r.tax).toBe(0);
    expect(r.taxableGains).toBe(0);
  });

  it("taxes LTCG 112 (other assets) at 12.5% post-change", () => {
    const r = computeCapitalGains(
      [entry({ section: "112", gain: 400000, saleDate: "2024-10-01" })],
      cg,
    );
    expect(r.tax).toBe(50000);
  });
});

describe("computeCapitalGains — unused basic-exemption set-off (issue #16)", () => {
  it("shelters gains fully when the unused band exceeds them (tax 0, income unchanged)", () => {
    // 111A post gain 2,00,000; unused basic-exemption band 3,00,000 covers it all.
    const r = computeCapitalGains(
      [entry({ section: "111A", gain: 200000, saleDate: "2024-08-01" })],
      cg,
      300000,
    );
    expect(r.tax).toBe(0);
    // taxableGains (which feeds total income) is unchanged — the band is a
    // nil-rate slab, not a deduction from income.
    expect(r.taxableGains).toBe(200000);
  });

  it("shelters only up to the unused band, taxing the remainder", () => {
    // 111A post 5,00,000; unused band 3,00,000 → (5L − 3L) @20% = 40,000.
    const r = computeCapitalGains(
      [entry({ section: "111A", gain: 500000, saleDate: "2024-08-01" })],
      cg,
      300000,
    );
    expect(r.tax).toBe(40000);
    expect(r.taxableGains).toBe(500000);
  });

  it("applies the band to the highest-taxed gains first (most beneficial)", () => {
    // 111A post 1,00,000 @20% and LTCG-112 post 1,00,000 @12.5%; band 1,00,000.
    // Beneficial order shelters the 20% gain first, leaving the 12.5% gain:
    //   tax = 1,00,000 @12.5% = 12,500 (not 1,00,000 @20% = 20,000).
    const r = computeCapitalGains(
      [
        entry({ section: "111A", gain: 100000, saleDate: "2024-08-01" }),
        entry({ section: "112", gain: 100000, saleDate: "2024-08-01" }),
      ],
      cg,
      100000,
    );
    expect(r.tax).toBe(12500);
    expect(r.breakdown.stcg111A).toBe(0);
    expect(r.breakdown.ltcg112).toBe(12500);
    expect(r.taxableGains).toBe(200000);
  });

  it("applies the ₹1.25L 112A exemption before the basic-exemption band", () => {
    // 112A post 4,25,000: first the 1,25,000 annual exemption → 3,00,000 taxable;
    // then the 1,00,000 unused band shelters part → (3L − 1L) @12.5% = 25,000.
    const r = computeCapitalGains(
      [entry({ section: "112A", gain: 425000, saleDate: "2024-09-01" })],
      cg,
      100000,
    );
    expect(r.tax).toBe(25000);
    expect(r.taxableGains).toBe(300000);
  });

  it("is a no-op when no band is passed (default 0)", () => {
    const r = computeCapitalGains(
      [entry({ section: "111A", gain: 500000, saleDate: "2024-08-01" })],
      cg,
    );
    expect(r.tax).toBe(100000);
  });
});
