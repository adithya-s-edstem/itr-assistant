import { useReturnStore } from "../../store/store";
import type { ResidentialStatus } from "../../model/return";
import { Screen, TextInput, Explainer, YesNo } from "../components";

export function AboutScreen() {
  const ret = useReturnStore((s) => s.ret);
  const update = useReturnStore((s) => s.update);
  const p = ret.personal;

  // "Did you live in India most of the year?" -> resident. The nuanced
  // non-resident sub-types stay behind the "No" answer.
  const livedInIndia = p.residentialStatus === "RES";

  return (
    <Screen eyebrow="About you" title="Tell us a little about yourself.">
      <div className="stack">
        <TextInput
          label="Your full name"
          value={p.name}
          autoFocus
          onChange={(v) => update({ personal: { name: v } })}
        />
        <TextInput
          label="PAN"
          placeholder="ABCDE1234F"
          value={p.pan}
          hint="Your 10-character Permanent Account Number."
          onChange={(v) => update({ personal: { pan: v.toUpperCase() } })}
        />
        <TextInput
          label="Date of birth"
          type="date"
          value={p.dateOfBirth}
          onChange={(v) => update({ personal: { dateOfBirth: v } })}
        />

        <div className="field">
          <span className="field-label">Did you live in India for most of the past year?</span>
          <YesNo
            value={livedInIndia}
            yesLabel="Yes, I live in India"
            noLabel="No, I lived abroad"
            onChange={(yes) => update({ personal: { residentialStatus: yes ? "RES" : "NRI" } })}
          />
          <Explainer label="Why we ask">
            Where you lived decides your “residential status”, which affects which form you file. If
            you spent most of the year in India, choose the first option.
          </Explainer>
        </div>

        {!livedInIndia && (
          <div className="field">
            <span className="field-label">Which best describes you?</span>
            <select
              value={p.residentialStatus}
              onChange={(e) =>
                update({ personal: { residentialStatus: e.target.value as ResidentialStatus } })
              }
            >
              <option value="NRI">I lived abroad for most of the year</option>
              <option value="RNOR">I recently moved back to India</option>
            </select>
          </div>
        )}
      </div>
    </Screen>
  );
}
