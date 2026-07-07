import { describe, expect, it } from "vitest";
import {
  ageAtFinancialYearEnd,
  ageOn,
  financialYearEnd,
  slabsForAge,
} from "./age";
import { AY_2025_26 } from "../config/ay2025-26";

describe("ageOn", () => {
  it("counts completed years when the birthday has passed", () => {
    // Born 15-Jan-1960, measured 31-Mar-2025 → 65th birthday already passed.
    expect(ageOn("1960-01-15", "2025-03-31")).toBe(65);
  });

  it("does not count the current year before the birthday", () => {
    // Born 15-Jun-1960, measured 31-Mar-2025 → still 64 (turns 65 in June).
    expect(ageOn("1960-06-15", "2025-03-31")).toBe(64);
  });

  it("treats a 31-Mar birthday as attained on 31 March", () => {
    expect(ageOn("1965-03-31", "2025-03-31")).toBe(60);
  });

  it("treats a 1-Apr birthday as not yet attained on 31 March", () => {
    // Turns 60 on 1-Apr-2025, which falls in the *next* financial year.
    expect(ageOn("1965-04-01", "2025-03-31")).toBe(59);
  });
});

describe("financialYearEnd", () => {
  it("returns the following 31 March", () => {
    expect(financialYearEnd("2024-25")).toBe("2025-03-31");
    expect(financialYearEnd("2025-26")).toBe("2026-03-31");
  });
});

describe("ageAtFinancialYearEnd", () => {
  it("measures age at the end of the financial year", () => {
    // FY 2024-25 ends 31-Mar-2025; born 01-Jan-1960 → 65.
    expect(ageAtFinancialYearEnd("1960-01-01", "2024-25")).toBe(65);
  });

  it("returns null when the date of birth is missing or malformed", () => {
    expect(ageAtFinancialYearEnd("", "2024-25")).toBeNull();
    expect(ageAtFinancialYearEnd("1960", "2024-25")).toBeNull();
  });
});

describe("slabsForAge — old regime AY 2025-26", () => {
  const old = AY_2025_26.old;

  it("uses the default slabs below 60", () => {
    expect(slabsForAge(old, 59)).toBe(old.slabs);
  });

  it("uses senior slabs from 60 to 79 (₹3L basic exemption)", () => {
    expect(slabsForAge(old, 60)).toBe(old.seniorSlabs![0].slabs);
    expect(slabsForAge(old, 79)).toBe(old.seniorSlabs![0].slabs);
    expect(slabsForAge(old, 60)![0]).toEqual({ upTo: 300000, rate: 0 });
  });

  it("uses super-senior slabs from 80 (₹5L basic exemption)", () => {
    expect(slabsForAge(old, 80)).toBe(old.seniorSlabs![1].slabs);
    expect(slabsForAge(old, 90)).toBe(old.seniorSlabs![1].slabs);
    expect(slabsForAge(old, 80)![0]).toEqual({ upTo: 500000, rate: 0 });
  });

  it("falls back to default slabs when age is unknown", () => {
    expect(slabsForAge(old, null)).toBe(old.slabs);
  });

  it("uses default slabs where no age bands are configured (new regime)", () => {
    // The new regime gives no extra exemption for age, so seniors use the same slabs.
    expect(slabsForAge(AY_2025_26.new, 85)).toBe(AY_2025_26.new.slabs);
  });
});
