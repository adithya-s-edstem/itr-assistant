import { describe, it, expect } from "vite-plus/test";
import { totalExemptAllowances } from "./exemptAllowances";

describe("totalExemptAllowances", () => {
  it("adds the computed HRA exemption to other manual allowances (e.g. LTA)", () => {
    // HRA: basic 6L, 50% = 3L; rent 2.4L - 60k = 1.8L; HRA 2L => least 1.8L.
    // Plus 20,000 of manually-entered LTA => 2,00,000.
    const total = totalExemptAllowances(
      { hraReceived: 200000, rentPaid: 240000, basicSalary: 600000, metro: true },
      20000,
    );
    expect(total).toBe(200000);
  });

  it("returns just the other allowances when the user isn't claiming HRA", () => {
    expect(totalExemptAllowances(null, 35000)).toBe(35000);
  });

  it("returns just the HRA exemption when there are no other allowances", () => {
    expect(
      totalExemptAllowances(
        { hraReceived: 50000, rentPaid: 300000, basicSalary: 600000, metro: true },
        0,
      ),
    ).toBe(50000);
  });

  it("floors negative manual entries at zero", () => {
    expect(totalExemptAllowances(null, -5000)).toBe(0);
  });
});
