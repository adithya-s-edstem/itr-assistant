/**
 * Exempt-allowance wiring — UI-only.
 *
 * The model stores a single `salary.exemptAllowances` figure (the total tax-free
 * portion of salary already excluded from taxable pay). The salary interview lets
 * the user compute the HRA slice with the {@link hraExemption} aid and enter any
 * other exempt allowances (e.g. LTA) manually; this combines the two into the one
 * number the engine sees. There is no automated Form-16 / AIS import — every input
 * is user-provided.
 */
import { hraExemption, type HraInputs } from "./hra";

/**
 * Total exempt salary allowances = computed HRA exemption (when the user is
 * claiming HRA) + any other manually-entered exempt allowances such as LTA.
 *
 * @param hra HRA inputs, or `null` when the user isn't claiming HRA.
 * @param otherExemptAllowances manually-entered exempt allowances (LTA, etc.).
 */
export function totalExemptAllowances(
  hra: HraInputs | null,
  otherExemptAllowances: number,
): number {
  const hraExempt = hra ? hraExemption(hra) : 0;
  return hraExempt + Math.round(Math.max(0, otherExemptAllowances));
}
