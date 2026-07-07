import { useState } from "react";
import { useReturnStore } from "../../store/store";
import { Screen, MoneyInput, Explainer, YesNo } from "../components";
import { formatINR } from "../format";
import { hraExemption, type HraInputs } from "../helpers/hra";
import { totalExemptAllowances } from "../helpers/exemptAllowances";

const EMPTY_HRA: HraInputs = { hraReceived: 0, rentPaid: 0, basicSalary: 0, metro: true };

export function SalaryScreen() {
  const salary = useReturnStore((s) => s.ret.salary);
  const d = useReturnStore((s) => s.ret.deductions);
  const update = useReturnStore((s) => s.update);
  const saved = useReturnStore((s) => s.flow.salaryExempt);
  const setFlow = useReturnStore((s) => s.setFlow);

  // The HRA helper's raw inputs are a calculation aid; only the resulting
  // tax-free amount is saved to salary.exemptAllowances. The raw inputs are
  // persisted in UI-only FlowState (flow.salaryExempt) so revisiting this screen
  // rehydrates the calculators from the real inputs — without that, they would
  // reset to zero and the next edit would silently wipe the stored exemption.
  // When nothing is persisted yet, infer "claiming HRA" from a pre-existing
  // exemption; once salaryExempt is saved, honour its stored useHra verbatim
  // (including undefined = "not answered", so an LTA-only user doesn't get the
  // HRA panel wrongly expanded on revisit).
  const [useHra, setUseHra] = useState<boolean | undefined>(
    saved ? saved.useHra : salary.exemptAllowances > 0 ? true : undefined,
  );
  const [hra, setHra] = useState<HraInputs>(saved?.hra ?? EMPTY_HRA);
  const [otherExempt, setOtherExempt] = useState(saved?.otherExempt ?? 0);

  const hraExempt = useHra ? hraExemption(hra) : 0;

  // Recompute salary.exemptAllowances from the current HRA inputs + manual LTA,
  // and persist the raw inputs so a later revisit rehydrates them.
  function writeExempt(nextHra: HraInputs, nextUseHra: boolean | undefined, nextOther: number) {
    setFlow({ salaryExempt: { useHra: nextUseHra, hra: nextHra, otherExempt: nextOther } });
    update({
      salary: { exemptAllowances: totalExemptAllowances(nextUseHra ? nextHra : null, nextOther) },
    });
  }

  function recomputeHra(next: HraInputs) {
    setHra(next);
    writeExempt(next, useHra, otherExempt);
  }

  function toggleHra(next: boolean) {
    setUseHra(next);
    writeExempt(hra, next, otherExempt);
  }

  function changeOther(next: number) {
    setOtherExempt(next);
    writeExempt(hra, useHra, next);
  }

  return (
    <Screen
      eyebrow="Your salary"
      title="How much did your job pay you?"
      intro={
        <p className="muted small">
          Type these figures in yourself from your Form 16 or payslip — there's no automatic Form
          16, AIS or bank/broker import, and HRA/LTA exemptions are the amounts you provide (the
          calculator below is just an aid).
        </p>
      }
    >
      <div className="stack">
        <MoneyInput
          label="Total salary for the year, before tax"
          value={salary.grossSalary}
          autoFocus
          hint={
            <Explainer label="Where do I find this?">
              It's the “Gross Salary” on your Form 16 (Part B) — your pay including bonuses and
              perks, before any tax was taken out.
            </Explainer>
          }
          onChange={(v) => update({ salary: { grossSalary: v } })}
        />

        <div className="field">
          <span className="field-label">Do you rent a home and get HRA in your salary?</span>
          <YesNo value={useHra} onChange={toggleHra} />
          <Explainer label="What's HRA?">
            House Rent Allowance is a part of many salaries. If you pay rent, some of it is
            tax-free. Answer yes and we'll work out the tax-free amount for you.
          </Explainer>
        </div>

        {useHra && (
          <div className="subcard stack">
            <MoneyInput
              label="HRA your employer paid you"
              value={hra.hraReceived}
              onChange={(v) => recomputeHra({ ...hra, hraReceived: v })}
            />
            <MoneyInput
              label="Total rent you paid for the year"
              value={hra.rentPaid}
              onChange={(v) => recomputeHra({ ...hra, rentPaid: v })}
            />
            <MoneyInput
              label="Your basic salary for the year"
              value={hra.basicSalary}
              hint="The “Basic” line on your payslip (plus DA, if any)."
              onChange={(v) => recomputeHra({ ...hra, basicSalary: v })}
            />
            <div className="field">
              <span className="field-label">Do you live in a big metro city?</span>
              <YesNo
                value={hra.metro}
                yesLabel="Yes (Delhi, Mumbai, Kolkata, Chennai)"
                noLabel="No, somewhere else"
                onChange={(v) => recomputeHra({ ...hra, metro: v })}
              />
            </div>
            <p className="result-hint">
              Tax-free portion of your HRA: <strong>{formatINR(hraExempt)}</strong>
              <br />
              <span className="muted small">We subtract this automatically.</span>
            </p>
          </div>
        )}

        <MoneyInput
          label="Other tax-free allowances, e.g. LTA (leave blank if none)"
          value={otherExempt}
          hint={
            <Explainer label="What goes here?">
              Any exempt allowance other than HRA — most commonly Leave Travel Allowance (LTA). We
              don't work these out for you: enter the exempt amount from your Form 16 / payslip.
              It's added to the HRA figure above and subtracted from your taxable salary.
            </Explainer>
          }
          onChange={changeOther}
        />

        {salary.exemptAllowances > 0 && (
          <p className="result-hint">
            Total tax-free allowances we'll subtract:{" "}
            <strong>{formatINR(salary.exemptAllowances)}</strong>
          </p>
        )}

        <MoneyInput
          label="Professional tax paid (leave blank if unsure)"
          value={salary.professionalTax}
          hint={
            <Explainer>
              A small tax some state governments deduct from salaries (often ₹200/month). Only helps
              under the older tax option. If you don't know, leave it blank.
            </Explainer>
          }
          onChange={(v) => update({ salary: { professionalTax: v } })}
        />

        <MoneyInput
          label="Employer's contribution to your NPS (leave blank if none)"
          value={d.s80CCD2}
          hint={
            <Explainer label="What's this?">
              If your employer pays into your National Pension System (NPS) account, that amount is
              tax-free under both tax options (Section 80CCD(2)) — up to 14% of your basic salary
              under the new option (10% under the old). Enter your basic salary below so we can
              apply the limit.
            </Explainer>
          }
          onChange={(v) => update({ deductions: { s80CCD2: v } })}
        />

        {d.s80CCD2 > 0 && (
          <MoneyInput
            label="Your basic salary + DA for the year"
            value={salary.basicSalary}
            hint="The “Basic” (plus Dearness Allowance) line on your payslip — used to cap the NPS deduction above."
            onChange={(v) => update({ salary: { basicSalary: v } })}
          />
        )}
      </div>
    </Screen>
  );
}
