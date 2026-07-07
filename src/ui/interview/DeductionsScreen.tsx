import { useReturnStore } from "../../store/store";
import { Screen, MoneyInput, Explainer, YesNo } from "../components";

export function DeductionsScreen() {
  const d = useReturnStore((s) => s.ret.deductions);
  const wants = useReturnStore((s) => s.flow.wantsDeductions);
  const setFlow = useReturnStore((s) => s.setFlow);
  const update = useReturnStore((s) => s.update);

  function setWants(v: boolean) {
    setFlow({ wantsDeductions: v });
    if (!v) {
      // Clear tax-saving figures if they say no, but keep the automatic
      // interest deductions (80TTA/80TTB) handled on the Interest screen.
      update({ deductions: { s80C: 0, s80CCD1B: 0, s80D: 0, s80G: 0, other: 0 } });
    }
  }

  return (
    <Screen
      eyebrow="Tax-saving"
      title="Did you save or spend on things that cut your tax?"
      intro={
        <p>
          Some savings and expenses lower your tax — but only under the older tax option.
          Don't worry about which option is better; we compare both and pick the cheaper.
        </p>
      }
    >
      <YesNo
        value={wants}
        yesLabel="Yes, I had some"
        noLabel="No / not sure"
        onChange={setWants}
      />

      {wants && (
        <div className="stack" style={{ marginTop: 18 }}>
          <MoneyInput
            label="Savings & investments"
            value={d.s80C}
            hint={<Explainer label="What counts?">
              PPF, EPF, life insurance premiums, ELSS mutual funds, home loan principal,
              and children's tuition fees. Counts up to ₹1.5 lakh (Section 80C).
            </Explainer>}
            onChange={(v) => update({ deductions: { s80C: v } })}
          />
          <MoneyInput
            label="Extra contribution to NPS"
            value={d.s80CCD1B}
            hint="National Pension System, up to ₹50,000 (Section 80CCD(1B))."
            onChange={(v) => update({ deductions: { s80CCD1B: v } })}
          />
          <MoneyInput
            label="Health insurance premiums"
            value={d.s80D}
            hint="Medical insurance for you and your family (Section 80D)."
            onChange={(v) => update({ deductions: { s80D: v } })}
          />
          <MoneyInput
            label="Donations to charity"
            value={d.s80G}
            hint="Eligible donations (Section 80G)."
            onChange={(v) => update({ deductions: { s80G: v } })}
          />
          <MoneyInput
            label="Anything else"
            value={d.other}
            hint="Other deductions you know you qualify for."
            onChange={(v) => update({ deductions: { other: v } })}
          />
        </div>
      )}
    </Screen>
  );
}
