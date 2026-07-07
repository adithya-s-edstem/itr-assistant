import { useState } from "react";
import { useReturnStore } from "../../store/store";
import type { CapitalGainEntry } from "../../model/return";
import { Screen, MoneyInput, Explainer, ChoiceCards, type Choice } from "../components";
import { formatINR } from "../format";
import { netGain } from "../helpers/capitalGain";

// Three plain options that map 1:1 to the special-rate sections the engine
// supports — so the user never sees a code.
const SALE_TYPES: Choice<CapitalGainEntry["section"]>[] = [
  {
    value: "111A",
    label: "Shares / equity funds held under 1 year",
    hint: "Sold within 12 months of buying",
  },
  { value: "112A", label: "Shares / equity funds held over 1 year", hint: "Sold after 12 months" },
  { value: "112", label: "Property, gold or other assets", hint: "Held long-term (over 2 years)" },
];

/** A small sale − purchase calculator that fills the profit field. */
function GainCalculator({ onUse }: { onUse: (v: number) => void }) {
  const [sale, setSale] = useState(0);
  const [buy, setBuy] = useState(0);
  const gain = netGain(sale, buy);
  return (
    <Explainer label="Help me work out the profit">
      <div className="stack">
        <MoneyInput label="What you sold it for" value={sale} onChange={setSale} />
        <MoneyInput label="What you originally paid" value={buy} onChange={setBuy} />
        <p className="result-hint">
          Profit: <strong>{formatINR(gain)}</strong>
          {gain < 0 && <span className="muted small"> (a loss)</span>}
        </p>
        <button type="button" className="secondary" onClick={() => onUse(gain)}>
          Use {formatINR(gain)}
        </button>
      </div>
    </Explainer>
  );
}

export function InvestmentsScreen() {
  const gains = useReturnStore((s) => s.ret.capitalGains);
  const broughtForward = useReturnStore((s) => s.ret.broughtForwardCapitalLosses);
  const update = useReturnStore((s) => s.update);

  function add() {
    const g: CapitalGainEntry = {
      id: `cg-${gains.length + 1}-${gains.reduce((n, c) => n + c.gain, 0)}`,
      section: "112A",
      gain: 0,
      saleDate: "",
    };
    update({ capitalGains: [...gains, g] });
  }
  function set(i: number, patch: Partial<CapitalGainEntry>) {
    update({ capitalGains: gains.map((g, idx) => (idx === i ? { ...g, ...patch } : g)) });
  }
  function remove(i: number) {
    update({ capitalGains: gains.filter((_, idx) => idx !== i) });
  }

  return (
    <Screen
      eyebrow="Things you sold"
      title="What did you sell for a profit?"
      intro={<p>Add each thing you sold — shares, mutual funds, property or gold.</p>}
    >
      {gains.length === 0 && <p className="muted">Nothing added yet.</p>}

      {gains.map((g, i) => (
        <div key={g.id} className="subcard stack">
          <div className="field">
            <span className="field-label">What did you sell?</span>
            <ChoiceCards
              options={SALE_TYPES}
              selected={[g.section]}
              onToggle={(v) => set(i, { section: v })}
            />
          </div>

          <MoneyInput
            label="Profit you made on this sale"
            value={g.gain}
            hint={<GainCalculator onUse={(v) => set(i, { gain: v })} />}
            onChange={(v) => set(i, { gain: v })}
          />

          <div className="field">
            <span className="field-label">Date you sold it</span>
            <input
              type="date"
              value={g.saleDate}
              onChange={(e) => set(i, { saleDate: e.target.value })}
            />
            <span className="field-hint">
              <Explainer label="Why the date matters">
                Tax rules for shares changed in July 2024, so the sale date can change the rate.
                Just enter the date on your sale statement.
              </Explainer>
            </span>
          </div>

          <button type="button" className="link danger" onClick={() => remove(i)}>
            Remove this sale
          </button>
        </div>
      ))}

      <button type="button" className="add-btn" onClick={add}>
        + Add {gains.length ? "another" : "a"} sale
      </button>

      <div className="subcard stack">
        <span className="field-label">Losses carried over from previous years</span>
        <p className="field-hint">
          <Explainer label="What's this?">
            If an earlier year's return reported a capital loss you couldn't fully use, you can
            carry it forward (up to eight years) and set it off against this year's profits. A
            short-term loss offsets any profit; a long-term loss offsets long-term profits only.
            Enter the amounts still unused.
          </Explainer>
        </p>
        <MoneyInput
          label="Short-term loss brought forward"
          value={broughtForward.shortTerm}
          onChange={(v) => update({ broughtForwardCapitalLosses: { shortTerm: v } })}
        />
        <MoneyInput
          label="Long-term loss brought forward"
          value={broughtForward.longTerm}
          onChange={(v) => update({ broughtForwardCapitalLosses: { longTerm: v } })}
        />
      </div>
    </Screen>
  );
}
