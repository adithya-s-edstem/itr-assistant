import { describe, expect, it } from "vitest";
import {
  ageForFinancialYear,
  ageOn,
  assessmentYearStart,
  slabsForAge,
} from "./age";
import { AY_2025_26 } from "../config/ay2025-26";

describe("ageOn", () => {
  it("counts completed years when the birthday has passed", () => {
    // Born 15-Jan-1960, measured 01-Apr-2025 → 65th birthday already passed.
    expect(ageOn("1960-01-15", "2025-04-01")).toBe(65);
  });

  it("does not count the current year before the birthday", () => {
    // Born 15-Jun-1960, measured 01-Apr-2025 → still 64 (turns 65 in June).
    expect(ageOn("1960-06-15", "2025-04-01")).toBe(64);
  });

  it("counts the year on the exact birthday", () => {
    expect(ageOn("1965-04-01", "2025-04-01")).toBe(60);
  });
});

describe("assessmentYearStart", () => {
  it("returns 1 April of the assessment year", () => {
    // FY 2024-25 → AY 2025-26 begins 01-Apr-2025.
    expect(assessmentYearStart("2024-25")).toBe("2025-04-01");
    expect(assessmentYearStart("2025-26")).toBe("2026-04-01");
  });
});

describe("ageForFinancialYear", () => {
  it("measures age as on 1 April of the assessment year", () => {
    // FY 2024-25; born 01-Jan-1960 → 65 on 01-Apr-2025.
    expect(ageForFinancialYear("1960-01-01", "2024-25")).toBe(65);
  });

  it("treats a 1-April birthday as senior (CBDT Circular 28/2016)", () => {
    // Born 01-Apr-1965: deemed to attain 60 on the preceding 31-Mar-2025, so a
    // senior for FY 2024-25. Measured at 01-Apr-2025 → exactly 60.
    expect(ageForFinancialYear("1965-04-01", "2024-25")).toBe(60);
  });

  it("does not treat a 2-April birthday as senior for that year", () => {
    // Born 02-Apr-1965 turns 60 on 02-Apr-2025, in the *next* previous year.
    expect(ageForFinancialYear("1965-04-02", "2024-25")).toBe(59);
  });

  it("returns null when the date of birth is missing or malformed", () => {
    expect(ageForFinancialYear("", "2024-25")).toBeNull();
    expect(ageForFinancialYear("1960", "2024-25")).toBeNull();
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
