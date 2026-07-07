import { useReturnStore } from "../../store/store";
import { Screen, MoneyInput, Explainer, YesNo } from "../components";

export function BusinessScreen() {
  const business = useReturnStore((s) => s.ret.business);
  const update = useReturnStore((s) => s.update);

  return (
    <Screen eyebrow="Freelance & business" title="How much did your business earn?">
      <div className="stack">
        <div className="field">
          <span className="field-label">Do you use the simplified “presumptive” scheme?</span>
          <YesNo
            value={business.isPresumptive}
            yesLabel="Yes"
            noLabel="No / not sure"
            onChange={(v) => update({ business: { isPresumptive: v } })}
          />
          <Explainer label="What's this?">
            A shortcut for small freelancers and businesses: instead of detailed accounts,
            you declare a fixed share of your income as profit. If you've never heard of
            it, choose “No”.
          </Explainer>
        </div>

        {business.isPresumptive ? (
          <MoneyInput
            label="Profit you're declaring under this scheme"
            value={business.presumptiveIncome}
            onChange={(v) => update({ business: { presumptiveIncome: v } })}
          />
        ) : (
          <MoneyInput
            label="Your net profit for the year"
            value={business.netProfit}
            hint="What you earned, minus your business expenses."
            onChange={(v) => update({ business: { netProfit: v } })}
          />
        )}
      </div>
    </Screen>
  );
}
