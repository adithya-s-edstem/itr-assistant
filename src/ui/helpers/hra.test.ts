import { describe, it, expect } from "vite-plus/test";
import { hraExemption } from "./hra";

describe("hraExemption", () => {
  it("takes the least of the three limits (rent-based binds here)", () => {
    // basic 6L: 50% = 3L; rent 2.4L - 10% of 6L (60k) = 1.8L; HRA received 2L.
    // least = 1.8L
    expect(
      hraExemption({ hraReceived: 200000, rentPaid: 240000, basicSalary: 600000, metro: true }),
    ).toBe(180000);
  });

  it("uses 40% for non-metro cities", () => {
    // basic 5L: 40% = 2L; rent 3L - 50k = 2.5L; HRA 2.2L => least = 2L
    expect(
      hraExemption({ hraReceived: 220000, rentPaid: 300000, basicSalary: 500000, metro: false }),
    ).toBe(200000);
  });

  it("is capped by HRA actually received", () => {
    expect(
      hraExemption({ hraReceived: 50000, rentPaid: 300000, basicSalary: 600000, metro: true }),
    ).toBe(50000);
  });

  it("never goes negative when rent is below 10% of salary", () => {
    expect(
      hraExemption({ hraReceived: 100000, rentPaid: 20000, basicSalary: 600000, metro: true }),
    ).toBe(0);
  });
});
