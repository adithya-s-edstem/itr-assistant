import { describe, expect, it } from "vite-plus/test";
import { computeCapitalGains } from "./capitalGains";
import { AY_2025_26 } from "../config/ay2025-26";
import type { CapitalGainEntry } from "../model/return";

const cg = AY_2025_26.capitalGains;

function entry(
  e: Partial<CapitalGainEntry> & Pick<CapitalGainEntry, "section" | "gain" | "saleDate">,
): CapitalGainEntry {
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

describe("computeCapitalGains — loss set-off and carry-forward (issue #18)", () => {
  it("sets a short-term loss off against long-term gains (§111A loss → any gain)", () => {
    // 112 post gain 3,00,000 (LTCG @12.5%) and a 111A post loss 1,00,000 (STCL).
    // STCL offsets any capital gain → 3,00,000 − 1,00,000 = 2,00,000 @12.5% = 25,000.
    const r = computeCapitalGains(
      [
        entry({ section: "112", gain: 300000, saleDate: "2024-08-01" }),
        entry({ section: "111A", gain: -100000, saleDate: "2024-08-01" }),
      ],
      cg,
    );
    expect(r.taxableGains).toBe(200000);
    expect(r.tax).toBe(25000);
    expect(r.carryForward).toEqual({ shortTerm: 0, longTerm: 0 });
  });

  it("restricts a long-term loss to long-term gains, leaving STCG taxed", () => {
    // 112A post 4,00,000 → less the 1,25,000 exemption = 2,75,000 LTCG @12.5%.
    // 111A post 3,00,000 STCG @20%. A 112 post loss 2,00,000 is a LTCL: it may
    // offset the 112A LTCG only, NOT the 111A STCG.
    //   112A: 2,75,000 − 2,00,000 = 75,000 @12.5% = 9,375.
    //   111A: 3,00,000 @20% = 60,000 (untouched).
    const r = computeCapitalGains(
      [
        entry({ section: "112A", gain: 400000, saleDate: "2024-08-01" }),
        entry({ section: "111A", gain: 300000, saleDate: "2024-08-01" }),
        entry({ section: "112", gain: -200000, saleDate: "2024-08-01" }),
      ],
      cg,
    );
    expect(r.breakdown.ltcg112A).toBe(9375);
    expect(r.breakdown.stcg111A).toBe(60000);
    expect(r.taxableGains).toBe(375000);
    expect(r.carryForward).toEqual({ shortTerm: 0, longTerm: 0 });
  });

  it("carries forward a long-term loss that exceeds long-term gains", () => {
    // 112A post 3,00,000 → less 1,25,000 exemption = 1,75,000 LTCG. A 112 post loss
    // 5,00,000 (LTCL) absorbs the 1,75,000, leaving 3,25,000 to carry forward.
    const r = computeCapitalGains(
      [
        entry({ section: "112A", gain: 300000, saleDate: "2024-08-01" }),
        entry({ section: "112", gain: -500000, saleDate: "2024-08-01" }),
      ],
      cg,
    );
    expect(r.taxableGains).toBe(0);
    expect(r.tax).toBe(0);
    expect(r.carryForward).toEqual({ shortTerm: 0, longTerm: 325000 });
  });

  it("sets a brought-forward short-term loss off against any current gain", () => {
    // 112 post gain 2,00,000 (LTCG @12.5%); brought-forward STCL 1,50,000.
    //   2,00,000 − 1,50,000 = 50,000 @12.5% = 6,250.
    const r = computeCapitalGains(
      [entry({ section: "112", gain: 200000, saleDate: "2024-08-01" })],
      cg,
      0,
      { shortTerm: 150000, longTerm: 0 },
    );
    expect(r.taxableGains).toBe(50000);
    expect(r.tax).toBe(6250);
    expect(r.carryForward).toEqual({ shortTerm: 0, longTerm: 0 });
  });

  it("keeps a brought-forward long-term loss off STCG and re-carries the balance", () => {
    // 111A post 1,00,000 STCG @20%; brought-forward LTCL 1,50,000 can offset LTCG
    // only → nothing absorbed, STCG taxed in full, whole LTCL carried forward again.
    const r = computeCapitalGains(
      [entry({ section: "111A", gain: 100000, saleDate: "2024-08-01" })],
      cg,
      0,
      { shortTerm: 0, longTerm: 150000 },
    );
    expect(r.taxableGains).toBe(100000);
    expect(r.tax).toBe(20000);
    expect(r.carryForward).toEqual({ shortTerm: 0, longTerm: 150000 });
  });

  it("absorbs current-year loss before brought-forward, carrying the bf remainder", () => {
    // 112 post gain 1,00,000 (LTCG). Current-year LTCL 60,000 (112 pre loss) is set
    // off first → 40,000 left; then bf LTCL 80,000 absorbs 40,000, leaving 40,000 of
    // the brought-forward loss to carry forward.
    const r = computeCapitalGains(
      [
        entry({ section: "112", gain: 100000, saleDate: "2024-08-01" }),
        entry({ section: "112", gain: -60000, saleDate: "2024-06-01" }),
      ],
      cg,
      0,
      { shortTerm: 0, longTerm: 80000 },
    );
    expect(r.taxableGains).toBe(0);
    expect(r.tax).toBe(0);
    expect(r.carryForward).toEqual({ shortTerm: 0, longTerm: 40000 });
  });

  it("composes set-off with the #16 basic-exemption band (set-off first)", () => {
    // 112 post 3,00,000 (LTCG @12.5%) and 111A post loss 1,00,000 (STCL). Set-off
    // leaves 2,00,000 taxable gain; a 1,00,000 unused basic-exemption band then
    // shelters half → 1,00,000 @12.5% = 12,500. taxableGains stays 2,00,000.
    const r = computeCapitalGains(
      [
        entry({ section: "112", gain: 300000, saleDate: "2024-08-01" }),
        entry({ section: "111A", gain: -100000, saleDate: "2024-08-01" }),
      ],
      cg,
      100000,
    );
    expect(r.taxableGains).toBe(200000);
    expect(r.tax).toBe(12500);
  });
});
