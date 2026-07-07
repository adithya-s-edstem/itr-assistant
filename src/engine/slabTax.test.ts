import { describe, expect, it } from "vite-plus/test";
import { slabTax } from "./slabTax";
import { AY_2026_27 } from "../config/ay2026-27";

const newSlabs = AY_2026_27.new.slabs;
const oldSlabs = AY_2026_27.old.slabs;

describe("slabTax — new regime AY 2026-27", () => {
  it("is nil up to the first slab", () => {
    expect(slabTax(400000, newSlabs)).toBe(0);
  });

  it("computes 60,000 at 12L", () => {
    // 4-8L @5% = 20000; 8-12L @10% = 40000
    expect(slabTax(1200000, newSlabs)).toBe(60000);
  });

  it("computes 1,20,000 at 16L", () => {
    // + 12-16L @15% = 60000
    expect(slabTax(1600000, newSlabs)).toBe(120000);
  });

  it("handles the open-ended top slab at 30L", () => {
    // 20000+40000+60000+80000+100000 (to 24L) + 6L@30% = 300000 + 180000
    expect(slabTax(3000000, newSlabs)).toBe(480000);
  });
});

describe("slabTax — old regime", () => {
  it("computes 12,500 at 5L", () => {
    expect(slabTax(500000, oldSlabs)).toBe(12500);
  });

  it("computes 1,12,500 at 10L", () => {
    // 2.5-5 @5% = 12500; 5-10 @20% = 100000
    expect(slabTax(1000000, oldSlabs)).toBe(112500);
  });
});
