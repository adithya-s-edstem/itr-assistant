import { useReturnStore } from "../../store/store";
import { Screen, MoneyInput, Explainer } from "../components";
import { formatINR } from "../format";
import { sumAmounts } from "../helpers/interest";

export function InterestScreen() {
  const other = useReturnStore((s) => s.ret.otherSources);
  const update = useReturnStore((s) => s.update);

  const total = sumAmounts([other.savingsInterest, other.fixedDepositInterest, other.dividends, other.other]);

  return (
    <Screen
      eyebrow="Interest & dividends"
      title="What did your savings and investments earn?"
      intro={<p>Enter what you can find — your bank app and broker statement have these numbers.</p>}
    >
      <div className="stack">
        <MoneyInput
          label="Interest from your savings bank account"
          value={other.savingsInterest}
          hint={<Explainer label="Good news">
            Up to ₹10,000 of savings-account interest is tax-free under the older option —
            we apply that for you automatically.
          </Explainer>}
          onChange={(v) =>
            // The savings-interest deduction (80TTA) is capped by the engine to the
            // interest actually earned, so we can safely claim the max when there's any.
            update({ otherSources: { savingsInterest: v }, deductions: { s80TTA: v > 0 ? 10000 : 0 } })
          }
        />
        <MoneyInput
          label="Interest from fixed deposits (FDs)"
          value={other.fixedDepositInterest}
          onChange={(v) => update({ otherSources: { fixedDepositInterest: v } })}
        />
        <MoneyInput
          label="Dividends from shares or mutual funds"
          value={other.dividends}
          onChange={(v) => update({ otherSources: { dividends: v } })}
        />
        <MoneyInput
          label="Any other income"
          value={other.other}
          hint="Gifts, prizes, or anything not covered above."
          onChange={(v) => update({ otherSources: { other: v } })}
        />

        {total > 0 && (
          <p className="result-hint">Total from interest & dividends: <strong>{formatINR(total)}</strong></p>
        )}
      </div>
    </Screen>
  );
}
