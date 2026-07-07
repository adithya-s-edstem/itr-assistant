import { describe, expect, it } from "vitest";
import { buildItrExport } from "./export";
import { emptyReturn, type TaxReturn } from "../model/return";

/** A valid-personal-info return for the given AY (PAN/DOB clear the export gate). */
function baseReturn(): TaxReturn {
  const r = emptyReturn("2026-27");
  r.personal.name = "Ravi Kumar Sharma";
  r.personal.pan = "ABCDE1234F";
  r.personal.dateOfBirth = "1985-06-15";
  r.personal.residentialStatus = "RES";
  r.personal.email = "ravi@example.com";
  r.personal.mobile = "9876543210";
  r.personal.address = "12 MG Road";
  return r;
}

describe("buildItrExport — ITR-1 eligible return", () => {
  it("returns a valid ITR-1 payload for a simple resident salaried return", () => {
    const r = baseReturn();
    r.salary.grossSalary = 600000;
    const res = buildItrExport(r);
    expect(res.selection.form).toBe("ITR-1");
    expect(["old", "new"]).toContain(res.regime);
    // The recommended-regime JSON is wrapped under ITR.ITR1.
    expect((res.payload as any).ITR.ITR1).toBeDefined();
    expect(res.validation.valid).toBe(true);
    expect(res.validation.errors).toEqual([]);
    // The `json` field is the stringified payload.
    expect(JSON.parse(res.json)).toEqual(res.payload);
  });
});

describe("buildItrExport — ITR-2 (implemented per issue #6)", () => {
  it("returns an ITR-2 payload for a return with sizeable capital gains (does NOT throw)", () => {
    // A 111A gain of 3,00,000 pushes the form to ITR-2. ITR-2 mapping is now
    // implemented, so this no longer throws the old "export pending" error.
    const r = baseReturn();
    r.salary.grossSalary = 1200000;
    r.capitalGains = [
      { id: "1", section: "111A", gain: 300000, saleDate: "2025-06-01" },
    ];
    const res = buildItrExport(r);
    expect(res.selection.form).toBe("ITR-2");
    expect((res.payload as any).ITR.ITR2).toBeDefined();
    expect(res.validation.valid).toBe(true);
  });
});

describe("buildItrExport — ITR-3 (export still pending)", () => {
  it("throws the 'not implemented yet' error for a business return", () => {
    // Business income routes to ITR-3, whose JSON mapping is not implemented — the
    // return computes correctly but export throws a clear pending error.
    const r = baseReturn();
    r.business.netProfit = 800000;
    expect(() => buildItrExport(r)).toThrow(/ITR-3 JSON mapping is not implemented yet/);
  });
});

describe("buildItrExport — personal-info gate", () => {
  it("throws before mapping when the PAN is missing/invalid", () => {
    const r = baseReturn();
    r.salary.grossSalary = 600000;
    r.personal.pan = ""; // fails validatePersonalInfo
    expect(() => buildItrExport(r)).toThrow(/personal details are invalid/);
  });

  it("throws when the date of birth is not a real calendar date", () => {
    const r = baseReturn();
    r.salary.grossSalary = 600000;
    r.personal.dateOfBirth = "2020-02-30"; // not a valid date
    expect(() => buildItrExport(r)).toThrow(/personal details are invalid/);
  });
});
