import { useReturnStore } from "../../store/store";
import type { HouseProperty } from "../../model/return";
import { Screen, MoneyInput, Explainer, YesNo } from "../components";

export function PropertyScreen() {
  const houses = useReturnStore((s) => s.ret.houseProperties);
  const update = useReturnStore((s) => s.update);

  function add() {
    const hp: HouseProperty = {
      type: "SOP",
      annualRent: 0,
      municipalTaxes: 0,
      homeLoanInterest: 0,
    };
    update({ houseProperties: [...houses, hp] });
  }
  function set(i: number, patch: Partial<HouseProperty>) {
    update({ houseProperties: houses.map((h, idx) => (idx === i ? { ...h, ...patch } : h)) });
  }
  function remove(i: number) {
    update({ houseProperties: houses.filter((_, idx) => idx !== i) });
  }

  return (
    <Screen
      eyebrow="Your home"
      title="Tell us about your property."
      intro={<p>Add each house or flat you own. Most people have just one.</p>}
    >
      {houses.length === 0 && <p className="muted">No property added yet.</p>}

      {houses.map((hp, i) => (
        <div key={i} className="subcard stack">
          <div className="field">
            <span className="field-label">Do you live in it, or rent it out?</span>
            <YesNo
              value={hp.type === "SOP"}
              yesLabel="I live in it"
              noLabel="I rent it out"
              onChange={(livesIn) => set(i, { type: livesIn ? "SOP" : "LOP" })}
            />
          </div>

          {hp.type === "LOP" && (
            <>
              <MoneyInput
                label="Total rent you received for the year"
                value={hp.annualRent}
                onChange={(v) => set(i, { annualRent: v })}
              />
              <MoneyInput
                label="Municipal / property tax you paid"
                value={hp.municipalTaxes}
                hint="Property tax paid to your local municipality."
                onChange={(v) => set(i, { municipalTaxes: v })}
              />
            </>
          )}

          <MoneyInput
            label="Home loan interest you paid this year"
            value={hp.homeLoanInterest}
            hint={
              <Explainer label="Where do I find this?">
                Your bank's home loan statement shows the interest paid for the year (not the
                principal).{" "}
                {hp.type === "SOP" &&
                  "For a home you live in, up to ₹2 lakh counts, and only under the older tax option."}
              </Explainer>
            }
            onChange={(v) => set(i, { homeLoanInterest: v })}
          />

          <button type="button" className="link danger" onClick={() => remove(i)}>
            Remove this property
          </button>
        </div>
      ))}

      <button type="button" className="add-btn" onClick={add}>
        + Add {houses.length ? "another" : "a"} property
      </button>
    </Screen>
  );
}
