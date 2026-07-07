/**
 * House Rent Allowance (HRA) exemption helper — UI-only.
 *
 * A first-time filer can't work out how much of their HRA is tax-free. This
 * computes it from three plain inputs and returns the exempt amount, which the
 * interview writes into `salary.exemptAllowances`. The tax engine is unchanged.
 *
 * Exempt HRA is the least of:
 *   1. the HRA your employer actually paid you,
 *   2. rent you paid minus 10% of your basic salary,
 *   3. 50% of basic salary (metro city) or 40% (non-metro).
 */
export interface HraInputs {
  /** HRA component your employer paid (from Form 16 / payslip). */
  hraReceived: number;
  /** Total rent you paid for the year. */
  rentPaid: number;
  /** Basic salary (+ dearness allowance) for the year. */
  basicSalary: number;
  /** True for a metro city (Delhi, Mumbai, Kolkata, Chennai). */
  metro: boolean;
}

export function hraExemption({ hraReceived, rentPaid, basicSalary, metro }: HraInputs): number {
  const byPercent = (metro ? 0.5 : 0.4) * Math.max(0, basicSalary);
  const byRent = rentPaid - 0.1 * Math.max(0, basicSalary);
  const exempt = Math.min(
    Math.max(0, hraReceived),
    Math.max(0, byRent),
    Math.max(0, byPercent),
  );
  return Math.round(Math.max(0, exempt));
}
