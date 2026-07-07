import { useState } from "react";
import { useReturnStore } from "../../store/store";
import { Screen, MoneyInput, Explainer, YesNo } from "../components";
import { formatINR } from "../format";
import { hraExemption } from "../helpers/hra";

export function SalaryScreen() {
  const salary = useReturnStore((s) => s.ret.salary);
  const d = useReturnStore((s) => s.ret.deductions);
  const update = useReturnStore((s) => s.update);

  // The HRA helper's raw inputs are a calculation aid; only the resulting
  // tax-free amount is saved (into salary.exemptAllowances).
  const [useHra, setUseHra] = useState<boolean | undefined>(salary.exemptAllowances > 0 ? true : undefined);
  const [hra, setHra] = useState({ hraReceived: 0, rentPaid: 0, basicSalary: 0, metro: true });

  function recomputeHra(next: typeof hra) {
    setHra(next);
    update({ salary: { exemptAllowances: hraExemption(next) } });
  }

  return (
    <Screen eyebrow="Your salary" title="How much did your job pay you?">
      <div className="stack">
        <MoneyInput
          label="Total salary for the year, before tax"
          value={salary.grossSalary}
          autoFocus
          hint={<Explainer label="Where do I find this?">
            It's the “Gross Salary” on your Form 16 (Part B) — your pay including bonuses
            and perks, before any tax was taken out.
          </Explainer>}
          onChange={(v) => update({ salary: { grossSalary: v } })}
        />

        <div className="field">
          <span className="field-label">Do you rent a home and get HRA in your salary?</span>
          <YesNo value={useHra} onChange={setUseHra} />
          <Explainer label="What's HRA?">
            House Rent Allowance is a part of many salaries. If you pay rent, some of it
            is tax-free. Answer yes and we'll work out the tax-free amount for you.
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
              Tax-free portion of your HRA: <strong>{formatINR(salary.exemptAllowances)}</strong>
              <br />
              <span className="muted small">We subtract this automatically.</span>
            </p>
          </div>
        )}

        <MoneyInput
          label="Professional tax paid (leave blank if unsure)"
          value={salary.professionalTax}
          hint={<Explainer>
            A small tax some state governments deduct from salaries (often ₹200/month).
            Only helps under the older tax option. If you don't know, leave it blank.
          </Explainer>}
          onChange={(v) => update({ salary: { professionalTax: v } })}
        />

        <MoneyInput
          label="Employer's contribution to your NPS (leave blank if none)"
          value={d.s80CCD2}
          hint={<Explainer label="What's this?">
            If your employer pays into your National Pension System (NPS) account, that
            amount is tax-free under both tax options (Section 80CCD(2)) — up to 14% of
            your basic salary under the new option (10% under the old). Enter your basic
            salary below so we can apply the limit.
          </Explainer>}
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
