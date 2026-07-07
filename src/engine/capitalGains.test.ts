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
