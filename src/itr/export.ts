import type { TaxReturn } from "../model/return";
import { computeReturn } from "../engine/computeReturn";
import { selectForm, type FormSelection } from "./selectForm";
import { mapItr1 } from "./mappers/itr1";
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
 * Only ITR-1 mapping exists so far; ITR-2 / ITR-3 mappers are stubbed and will
 * throw until implemented (build order per the plan: ITR-1 -> ITR-2 -> ITR-3).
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
    case "ITR-3":
      throw new Error(
        `${selection.form} JSON mapping is not implemented yet. ` +
          `The return computes correctly; only the JSON export for ${selection.form} is pending.`,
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
