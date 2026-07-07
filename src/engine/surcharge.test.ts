import { describe, expect, it } from "vitest";
import { computeSurcharge } from "./surcharge";
import { slabTax } from "./slabTax";
import { computeReturn } from "./computeReturn";
import { getConfig } from "../config";
import { emptyReturn } from "../model/return";
import type { CapitalGainsResult } from "./capitalGains";

// New-regime AY 2026-27 config drives these cases:
//   surcharge bands: >5,00,00,000? no — >50L @10%, >1Cr @15%, >2Cr @25%
//     ({ >5000000: 0.10 }, { >10000000: 0.15 }, { >20000000: 0.25 })
//   surchargeCap 0.25 (whole-return), cgSurchargeCap 0.15 (111A/112A only)
//   slabs (AY 2026-27): 0-4L nil; 4-8L 5%; 8-12L 10%; 12-16L 15%;
//                       16-20L 20%; 20-24L 25%; >24L 30%.
const NEW = getConfig("2026-27").new;
const slabAt = (inc: number) => slabTax(inc, NEW.slabs);

/** Zero capital-gains-tax breakdown. */
const NO_CG: CapitalGainsResult["breakdown"] = {
  stcg111A: 0,
  ltcg112A: 0,
  ltcg112: 0,
};

describe("computeSurcharge — no surcharge below the first band", () => {
  it("returns 0 when total income is at or below ₹50L", () => {
    // Income 40,00,000 < 50,00,000 first band → no band crossed → surcharge 0,
    // regardless of the tax amount.
    expect(computeSurcharge(780000, 4000000, NO_CG, 4000000, NEW, slabAt)).toBe(0);
  });
});

describe("computeSurcharge — plain high income, no capital gains", () => {
  it("charges the band rate with no marginal relief at ₹60L (old behaviour)", () => {
    // Normal taxable income 60,00,000; no CG.
    //   slab tax at 60L: 4-8L 20,000 + 8-12L 40,000 + 12-16L 60,000 + 16-20L 80,000
    //     + 20-24L 1,00,000 + 24-60L @30% = 36,00,000·0.30 = 10,80,000 = 13,80,000.
    //   band: 60L > 50L → 10%; cap 25% not binding → normalRate 10%.
    //   gross surcharge = 13,80,000 · 0.10 = 1,38,000.
    //   marginal relief: threshold 50L, excess 10,00,000; slab tax at 50L = 10,80,000
    //     (4L..24L bands 3,00,000 + 24-50L @30% 26,00,000·0.30 = 7,80,000).
    //     relief = 13,80,000 + 1,38,000 − (10,80,000 + 10,00,000) < 0 → no relief.
    const normalTax = slabAt(6000000); // 13,80,000
    expect(normalTax).toBe(1380000);
    // taxableNormal 60L: min(60L, 50L threshold) = 50L → slab tax at 50L, as before.
    expect(computeSurcharge(normalTax, 6000000, NO_CG, 6000000, NEW, slabAt)).toBe(138000);
  });
});

describe("computeSurcharge — 111A/112A surcharge capped at 15% over ₹2Cr", () => {
  it("caps the CG-pool surcharge at 15% while normal income is surcharged at 25%", () => {
    // Total income 2,50,00,000 (> 2Cr) → band 25%.
    //   normalRate  = min(25%, surchargeCap 25%) = 25%.
    //   cappedRate  = min(25%, cgSurchargeCap 15%) = 15%.
    // Pools: normal slab tax after rebate 10,00,000; LTCG-112 tax 3,00,000;
    //        STCG-111A tax 20,00,000; LTCG-112A tax 5,00,000.
    //   cappedPool = 20,00,000 + 5,00,000 = 25,00,000.
    //   normalPool = 10,00,000 + 3,00,000 = 13,00,000.
    //   gross surcharge = 13,00,000·0.25 + 25,00,000·0.15 = 3,25,000 + 3,75,000 = 7,00,000.
    // Income far above the 2Cr threshold → marginal relief negative → net = gross.
    const cg: CapitalGainsResult["breakdown"] = {
      stcg111A: 2000000,
      ltcg112A: 500000,
      ltcg112: 300000,
    };
    // normalTaxAfterRebate 10,00,000 is supplied directly; taxableNormal (the
    // slab-rate income) only feeds the marginal-relief baseline, which is
    // inapplicable here (income 2.5Cr is 50L above the 2Cr threshold → relief
    // negative). A below-threshold value is passed to reflect that slab income is
    // well under 2Cr.
    const surcharge = computeSurcharge(1000000, 4000000, cg, 25000000, NEW, slabAt);
    expect(surcharge).toBe(700000);
    // Without the 15% cap the CG pool would be surcharged at 25% too:
    //   13,00,000·0.25 + 25,00,000·0.25 = 9,50,000. The cap saves 2,50,000.
    expect(surcharge).toBe(1300000 * 0.25 + 2500000 * 0.15);
    expect(surcharge).toBeLessThan(1300000 * 0.25 + 2500000 * 0.25);
  });
});

describe("computeSurcharge — marginal relief with CG tax at the threshold (#11)", () => {
  it("includes special-rate CG tax in the tax-at-threshold baseline", () => {
    // Normal taxable income exactly 50,00,000; LTCG-112 (other assets) gain
    // 1,00,000 taxed at 12.5% = 12,500 pushes total income to 51,00,000 (> 50L).
    //   normal slab tax at 50L = 10,80,000 (see above); LTCG-112 tax = 12,500.
    //   band 10%; caps not binding → normalRate = cappedRate = 10%.
    //   normalPool = 10,80,000 + 12,500 = 10,92,500; cappedPool = 0.
    //   gross surcharge = 10,92,500 · 0.10 = 1,09,250.
    //   marginal relief: threshold 50L, excess 1,00,000. Tax at threshold now
    //     INCLUDES the CG tax: slab tax at 50L 10,80,000 + LTCG-112 12,500 = 10,92,500;
    //     lower band 0 → surcharge at threshold 0 → total at threshold 10,92,500.
    //     taxActual = 10,92,500. relief = 10,92,500 + 1,09,250
    //       − (10,92,500 + 1,00,000) = 9,250. net = 1,09,250 − 9,250 = 1,00,000.
    // Regression for #11: the OLD baseline ignored the 12,500 CG tax, giving
    //   relief 21,750 and understating the surcharge to 87,500.
    const cg: CapitalGainsResult["breakdown"] = {
      stcg111A: 0,
      ltcg112A: 0,
      ltcg112: 12500,
    };
    const normalTax = slabAt(5000000); // 10,80,000
    expect(normalTax).toBe(1080000);
    // taxableNormal is exactly 50,00,000 (the threshold), so min(taxableNormal,
    // threshold) = 50L → slab tax at 50L, matching the derivation above.
    expect(computeSurcharge(normalTax, 5000000, cg, 5100000, NEW, slabAt)).toBe(100000);
  });
});

describe("computeSurcharge — marginal relief when CG (not slab income) crosses the threshold (#45)", () => {
  it("values slab tax on actual normal income, not the full threshold", () => {
    // Slab-rate income 1,00,00,000 (slab tax 25,80,000) + a post-23-Jul-2024
    // STCG-111A gain 1,00,50,000 (tax @20% = 20,10,000). Total income 2,00,50,000
    // is just 50,000 over the 2Cr band, and the excess is entirely CG — the slab
    // income (1Cr) is well below 2Cr.
    //   band 25%; normalRate min(25%,25%)=25%; cappedRate min(25%,15%)=15%.
    //   normalPool = 25,80,000; cappedPool = 20,10,000.
    //   gross surcharge = 25,80,000·0.25 + 20,10,000·0.15 = 6,45,000 + 3,01,500 = 9,46,500.
    //   taxActual (pre-surcharge) = 25,80,000 + 20,10,000 = 45,90,000.
    // Marginal relief at the 2Cr threshold, excess 50,000:
    //   slab tax at threshold = slab tax on min(1,00,00,000, 2Cr) = slab tax at 1Cr
    //     = 25,80,000 (NOT slab tax at 2Cr 55,80,000 — that phantom tax is the bug).
    //   lower band (income 2Cr, bands below 2Cr): >1Cr → 15% for both pools.
    //   surcharge at threshold = 25,80,000·0.15 + 20,10,000·0.15 = 3,87,000 + 3,01,500 = 6,88,500.
    //   tax at threshold = 25,80,000 + 20,10,000 = 45,90,000; total = 52,78,500.
    //   relief = 45,90,000 + 9,46,500 − (52,78,500 + 50,000) = 55,36,500 − 53,28,500 = 2,08,000.
    //   net surcharge = 9,46,500 − 2,08,000 = 7,38,500.
    // The buggy baseline (slab tax at the full 2Cr) made relief negative and
    // charged the full 9,46,500 — a cliff where 50,000 more income cost ~2.8L of
    // extra tax and post-tax income fell.
    const cg: CapitalGainsResult["breakdown"] = {
      stcg111A: 2010000,
      ltcg112A: 0,
      ltcg112: 0,
    };
    const normalTax = slabAt(10000000); // 25,80,000
    expect(normalTax).toBe(2580000);
    const surcharge = computeSurcharge(normalTax, 10000000, cg, 20050000, NEW, slabAt);
    expect(surcharge).toBe(738500);
    // Marginal relief is now granted: net surcharge is below the un-relieved gross.
    expect(surcharge).toBeLessThan(2580000 * 0.25 + 2010000 * 0.15); // < 9,46,500
  });
});

describe("computeReturn — end-to-end 111A surcharge cap (#17)", () => {
  it("caps 111A surcharge at 15% in a full return over ₹2Cr (new regime)", () => {
    // AY 2026-27, new regime. Other-sources normal income 1,00,00,000 and a single
    // post-23-Jul-2024 STCG-111A gain 1,50,00,000 (taxed @20%).
    //   normal taxable 1,00,00,000 → slab tax:
    //     3,00,000 (4L..24L bands) + 24L-1Cr @30% 76,00,000·0.30 = 22,80,000 = 25,80,000.
    //   111A tax = 1,50,00,000 · 0.20 = 30,00,000.
    //   total income 2,50,00,000 (> 2Cr) → band 25%.
    //   normalPool 25,80,000 @25% = 6,45,000; cappedPool 30,00,000 @15% = 4,50,000.
    //   gross surcharge = 10,95,000 (marginal relief negative → net = gross).
    //   cess = (25,80,000 + 30,00,000 + 10,95,000)·4% = 66,75,000·0.04 = 2,67,000.
    //   total liability = 25,80,000 + 30,00,000 + 10,95,000 + 2,67,000 = 69,42,000.
    const r = emptyReturn("2026-27");
    r.otherSources.other = 10000000;
    r.capitalGains = [
      { id: "1", section: "111A", gain: 15000000, saleDate: "2025-08-01" },
    ];
    const c = computeReturn(r);
    expect(c.new.tax.slabTax).toBe(2580000);
    expect(c.new.tax.capitalGainsTax).toBe(3000000);
    expect(c.new.tax.surcharge).toBe(1095000);
    // Cap saves 30,00,000·(0.25 − 0.15) = 3,00,000 vs. a flat-25% surcharge.
    expect(c.new.tax.surcharge).toBe(2580000 * 0.25 + 3000000 * 0.15);
    expect(c.new.tax.totalLiability).toBe(6942000);
  });
});
