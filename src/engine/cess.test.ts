import { describe, expect, it } from "vite-plus/test";
import { computeCess } from "./cess";
import { getConfig } from "../config";

// Health & Education Cess is a flat rate applied on (income tax + surcharge).
// The rate comes from the per-AY config (`cessRate`), not hardcoded here.
const CESS_RATE = getConfig("2026-27").cessRate; // 0.04

describe("computeCess", () => {
  it("applies the config cess rate to the (tax + surcharge) base", () => {
    // 4% of 1,00,000 = 4,000.
    expect(computeCess(100000, CESS_RATE)).toBe(4000);
  });

  it("is zero on a zero base", () => {
    expect(computeCess(0, CESS_RATE)).toBe(0);
  });

  it("floors a negative base at zero (never a negative cess)", () => {
    // Math.max(0, base) guards against a negative (tax + surcharge).
    expect(computeCess(-50000, CESS_RATE)).toBe(0);
  });

  it("does not round — returns the exact fractional cess", () => {
    // 4% of 1,25,001 = 5,000.04 (final rounding happens later, in §288B).
    expect(computeCess(125001, CESS_RATE)).toBeCloseTo(5000.04, 5);
  });

  it("honours an arbitrary rate argument", () => {
    // 10% of 2,00,000 = 20,000 — the rate is a parameter, nothing is inlined.
    expect(computeCess(200000, 0.1)).toBe(20000);
  });
});
