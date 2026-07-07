import { describe, it, expect } from "vite-plus/test";
import { netGain, isLongTerm, sectionFor } from "./capitalGain";

describe("netGain", () => {
  it("subtracts purchase and expenses from sale value", () => {
    expect(netGain(150000, 100000, 2000)).toBe(48000);
  });
  it("can be negative (a loss)", () => {
    expect(netGain(80000, 100000)).toBe(-20000);
  });
});

describe("isLongTerm", () => {
  it("equity is long-term after 12 months", () => {
    expect(isLongTerm("equity", 13)).toBe(true);
    expect(isLongTerm("equity", 12)).toBe(false);
  });
  it("other assets are long-term after 24 months", () => {
    expect(isLongTerm("other", 25)).toBe(true);
    expect(isLongTerm("other", 24)).toBe(false);
  });
});

describe("sectionFor", () => {
  it("maps equity gains to 111A (short) and 112A (long)", () => {
    expect(sectionFor("equity", false)).toBe("111A");
    expect(sectionFor("equity", true)).toBe("112A");
  });
  it("maps long-term other assets to 112", () => {
    expect(sectionFor("other", true)).toBe("112");
  });
  it("returns null for short-term non-equity (slab-taxed, not special)", () => {
    expect(sectionFor("other", false)).toBeNull();
  });
});
