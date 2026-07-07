import { useReturnStore } from "../../store/store";
import { Screen, MoneyInput, Explainer } from "../components";

export function TaxesPaidScreen() {
  const t = useReturnStore((s) => s.ret.taxesPaid);
  const update = useReturnStore((s) => s.update);

  return (
    <Screen
      eyebrow="Tax already paid"
      title="Has any tax already been paid for you?"
      intro={
        <p>
          Often tax is deducted before you're even paid (called TDS). We subtract what's already
          paid, so you only owe — or get back — the difference.
        </p>
      }
    >
      <div className="stack">
        <MoneyInput
          label="Tax deducted from your salary"
          value={t.tdsSalary}
          hint={
            <Explainer label="Where do I find this?">
              This is “TDS” — tax your employer already cut from your pay. It's on your Form 16 and
              Form 26AS.
            </Explainer>
          }
          onChange={(v) => update({ taxesPaid: { tdsSalary: v } })}
        />
        <MoneyInput
          label="Tax deducted from other income"
          value={t.tdsOther}
          hint="e.g. tax the bank cut from your FD interest."
          onChange={(v) => update({ taxesPaid: { tdsOther: v } })}
        />
        <MoneyInput
          label="Advance tax you paid during the year"
          value={t.advanceTax}
          hint="Tax you paid in instalments before the year ended. Leave blank if none."
          onChange={(v) => update({ taxesPaid: { advanceTax: v } })}
        />
        <MoneyInput
          label="Any tax you paid yourself afterwards"
          value={t.selfAssessmentTax}
          hint="“Self-assessment” tax paid while filing. Leave blank if none."
          onChange={(v) => update({ taxesPaid: { selfAssessmentTax: v } })}
        />
      </div>
    </Screen>
  );
}
