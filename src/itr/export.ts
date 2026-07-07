import type { TaxReturn } from "../model/return";
import { computeReturn } from "../engine/computeReturn";
import { selectForm, type FormSelection } from "./selectForm";
import { mapItr1 } from "./mappers/itr1";
import { mapItr2 } from "./mappers/itr2";
import { validateItrJson, validatePersonalInfo, type ValidationResult } from "./validate";

export interface ExportResult {
  selection: FormSelection;
  regime: "old" | "new";
  payload: unknown;
  validation: ValidationResult;
  json: string;
}

/**
 * Produce the ITR JSON for a return using the recommended regime.
 * ITR-1 and ITR-2 mapping are implemented. ITR-3 (business/professional income)
 * still throws: its return computes correctly, but the ITR-3 form requires
 * business schedules (P&L / balance-sheet / presumptive-turnover detail) that the
 * current `TaxReturn` model does not capture, so a faithful JSON cannot yet be
 * emitted (build order per the plan: ITR-1 -> ITR-2 -> ITR-3).
 */
export function buildItrExport(ret: TaxReturn, schema?: object): ExportResult {
  const personal = validatePersonalInfo(ret.personal);
  if (!personal.valid) {
    throw new Error(
      `Cannot export: personal details are invalid. ${personal.errors.join("; ")}`,
    );
  }

  // Export the normalized (trimmed) PAN/DOB that were validated, so a padded
  // value that cleared the gate can't reach the JSON with surrounding whitespace.
  const normalizedRet: TaxReturn = {
    ...ret,
    personal: { ...ret.personal, ...personal.normalized },
  };

  const comp = computeReturn(normalizedRet);
  const selection = selectForm(normalizedRet);
  const regime = comp.recommended;
  const regimeComp = comp[regime];

  let payload: unknown;
  switch (selection.form) {
    case "ITR-1":
      payload = mapItr1(normalizedRet, regimeComp);
      break;
    case "ITR-2":
      payload = mapItr2(normalizedRet, regimeComp);
      break;
    case "ITR-3":
      throw new Error(
        "ITR-3 JSON mapping is not implemented yet. The return computes correctly, " +
          "but ITR-3 requires business schedules (P&L / balance-sheet / presumptive " +
          "detail) that the current data model does not capture; only the JSON export " +
          "for ITR-3 is pending.",
      );
  }

  const validation = validateItrJson(payload, schema);
  return {
    selection,
    regime,
    payload,
    validation,
    json: JSON.stringify(payload, null, 2),
  };
}
