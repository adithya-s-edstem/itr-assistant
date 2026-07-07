import { describe, expect, it } from "vite-plus/test";
import { validatePersonalInfo, PAN_REGEX } from "./validate";
import { buildItrExport } from "./export";
import { emptyReturn, type TaxReturn } from "../model/return";

describe("validatePersonalInfo — PAN", () => {
  it("accepts a well-formed PAN (5 letters, 4 digits, 1 letter)", () => {
    const r = validatePersonalInfo({ pan: "ABCDE1234F", dateOfBirth: "1990-01-01" });
    expect(r.valid).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it("PAN_REGEX matches the canonical form and rejects malformed ones", () => {
    expect(PAN_REGEX.test("ABCDE1234F")).toBe(true);
    expect(PAN_REGEX.test("abcde1234f")).toBe(false); // lowercase
    expect(PAN_REGEX.test("ABCD1234F")).toBe(false); // only 4 leading letters
    expect(PAN_REGEX.test("ABCDE12345")).toBe(false); // trailing digit not letter
    expect(PAN_REGEX.test("ABCDE123F")).toBe(false); // only 3 digits
    expect(PAN_REGEX.test("ABCDE1234FG")).toBe(false); // too long
  });

  it("rejects an empty PAN", () => {
    const r = validatePersonalInfo({ pan: "", dateOfBirth: "1990-01-01" });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /PAN is required/.test(e))).toBe(true);
  });

  it("rejects a malformed PAN with a descriptive message", () => {
    const r = validatePersonalInfo({ pan: "12345ABCDF", dateOfBirth: "1990-01-01" });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /is not valid/.test(e))).toBe(true);
  });

  it("trims surrounding whitespace before validating PAN", () => {
    const r = validatePersonalInfo({ pan: "  ABCDE1234F  ", dateOfBirth: "1990-01-01" });
    expect(r.valid).toBe(true);
  });
});

describe("validatePersonalInfo — date of birth", () => {
  it("accepts a real past yyyy-mm-dd date", () => {
    const r = validatePersonalInfo({ pan: "ABCDE1234F", dateOfBirth: "1985-12-31" });
    expect(r.valid).toBe(true);
  });

  it("rejects an empty DOB", () => {
    const r = validatePersonalInfo({ pan: "ABCDE1234F", dateOfBirth: "" });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /Date of birth is required/.test(e))).toBe(true);
  });

  it("rejects a non-ISO format (dd/mm/yyyy)", () => {
    const r = validatePersonalInfo({ pan: "ABCDE1234F", dateOfBirth: "31/12/1985" });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /not a valid yyyy-mm-dd date/.test(e))).toBe(true);
  });

  it("rejects an impossible calendar date (2021-02-30)", () => {
    const r = validatePersonalInfo({ pan: "ABCDE1234F", dateOfBirth: "2021-02-30" });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /not a valid yyyy-mm-dd date/.test(e))).toBe(true);
  });

  it("rejects a future date", () => {
    const r = validatePersonalInfo({ pan: "ABCDE1234F", dateOfBirth: "2999-01-01" });
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => /is in the future/.test(e))).toBe(true);
  });

  it("collects both PAN and DOB errors together", () => {
    const r = validatePersonalInfo({ pan: "bad", dateOfBirth: "not-a-date" });
    expect(r.valid).toBe(false);
    expect(r.errors.length).toBe(2);
  });
});

describe("buildItrExport gates on personal-info validity", () => {
  function itr1Return(): TaxReturn {
    const r = emptyReturn("2026-27");
    r.personal.name = "Test Assessee";
    r.personal.pan = "ABCDE1234F";
    r.personal.dateOfBirth = "1990-01-01";
    r.salary.grossSalary = 1200000;
    return r;
  }

  it("exports when PAN and DOB are valid", () => {
    const res = buildItrExport(itr1Return());
    expect(res.selection.form).toBe("ITR-1");
    const pan = (res.payload as any).ITR.ITR1.PersonalInfo.PAN;
    expect(pan).toBe("ABCDE1234F");
  });

  it("exports the trimmed PAN/DOB, not the padded input", () => {
    const r = itr1Return();
    r.personal.pan = "  ABCDE1234F  ";
    r.personal.dateOfBirth = "  1990-01-01  ";
    const res = buildItrExport(r);
    const info = (res.payload as any).ITR.ITR1.PersonalInfo;
    expect(info.PAN).toBe("ABCDE1234F");
    expect(info.DOB).toBe("1990-01-01");
  });

  it("throws (no JSON emitted) for a malformed PAN", () => {
    const r = itr1Return();
    r.personal.pan = "INVALID";
    expect(() => buildItrExport(r)).toThrow(/personal details are invalid/i);
  });

  it("throws (no JSON emitted) for a malformed DOB", () => {
    const r = itr1Return();
    r.personal.dateOfBirth = "1990-13-40";
    expect(() => buildItrExport(r)).toThrow(/personal details are invalid/i);
  });
});
