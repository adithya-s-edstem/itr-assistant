import Ajv, { type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** PAN format: 5 letters, 4 digits, then 1 letter (e.g. ABCDE1234F). */
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export interface PersonalValidationResult extends ValidationResult {
  /**
   * The trimmed PAN and DOB the caller should export. Validation trims before
   * checking, so the export must use these normalized values — not the raw
   * input — otherwise a padded value that passed the gate would still reach the
   * JSON with surrounding whitespace.
   */
  normalized: { pan: string; dateOfBirth: string };
}

/**
 * Validate the assessee's PAN and date of birth before the return is exported.
 *
 * The portal rejects a file whose PAN is malformed or whose DOB is not a real
 * calendar date, and until now those values flowed straight into the JSON. This
 * catches them up front and surfaces a clear message instead of emitting a file
 * that will bounce. It also returns the normalized (trimmed) values so the
 * caller exports exactly what was validated.
 */
export function validatePersonalInfo(personal: {
  pan: string;
  dateOfBirth: string;
}): PersonalValidationResult {
  const errors: string[] = [];

  const pan = (personal.pan ?? "").trim();
  if (!pan) {
    errors.push("PAN is required");
  } else if (!PAN_REGEX.test(pan)) {
    errors.push(
      `PAN "${pan}" is not valid — expected 5 letters, 4 digits, then 1 letter (e.g. ABCDE1234F)`,
    );
  }

  const dob = (personal.dateOfBirth ?? "").trim();
  if (!dob) {
    errors.push("Date of birth is required");
  } else if (!isValidIsoDate(dob)) {
    errors.push(`Date of birth "${dob}" is not a valid yyyy-mm-dd date`);
  } else if (isFutureDate(dob)) {
    errors.push(`Date of birth "${dob}" is in the future`);
  }

  return { valid: errors.length === 0, errors, normalized: { pan, dateOfBirth: dob } };
}

/** True when `s` is a real calendar date in strict yyyy-mm-dd form. */
function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  // Round-trip through UTC so out-of-range parts (e.g. 2020-02-30) are rejected.
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/** True when the ISO date `s` is later than the current instant. */
function isFutureDate(s: string): boolean {
  return new Date(`${s}T00:00:00Z`).getTime() > Date.now();
}

/**
 * Validate an ITR JSON payload against the official schema.
 *
 * The official ITR JSON schemas are large and change yearly. Download the relevant
 * schema for the form/AY from incometax.gov.in, drop it into `src/itr/schema/`, and
 * pass it here. Until a schema is supplied, `validateItrJson` falls back to a light
 * structural check so the export flow still works end-to-end.
 */
export function validateItrJson(payload: unknown, schema?: object): ValidationResult {
  if (schema) {
    const ajv = new Ajv({ allErrors: true, strict: false });
    addFormats(ajv);
    const validate: ValidateFunction = ajv.compile(schema);
    const valid = validate(payload) as boolean;
    return {
      valid,
      errors: (validate.errors ?? []).map(
        (e) => `${e.instancePath || "(root)"} ${e.message ?? "invalid"}`,
      ),
    };
  }
  return structuralCheck(payload);
}

/**
 * Structural check used when no official schema is loaded. It is *not* a substitute
 * for the real schema (download it into `src/itr/schema/` and pass it in), but it
 * catches a mapper that drops a whole required block — asserting the top-level `ITR`
 * wrapper, a form object, and, for ITR-1, each schedule the portal expects
 * (PersonalInfo with PAN, FilingStatus, income/tax computation, taxes paid, refund,
 * verification).
 */
function structuralCheck(payload: unknown): ValidationResult {
  const errors: string[] = [];
  const p = payload as Record<string, unknown> | null;
  if (!p || typeof p !== "object") {
    return { valid: false, errors: ["Payload is not an object"] };
  }
  const itr = p.ITR as Record<string, unknown> | undefined;
  if (!itr) {
    errors.push("Missing top-level 'ITR' key");
    return { valid: false, errors };
  }
  const formKey = Object.keys(itr)[0] as string | undefined;
  if (!formKey) {
    errors.push("ITR contains no form object");
    return { valid: false, errors };
  }

  if (formKey === "ITR1") {
    const form = itr.ITR1 as Record<string, unknown>;
    const require = (path: string, present: boolean) => {
      if (!present) errors.push(`ITR-1 is missing required block '${path}'`);
    };
    const personal = form.PersonalInfo as Record<string, unknown> | undefined;
    require("PersonalInfo", !!personal);
    require("PersonalInfo.PAN", !!(personal && personal.PAN));
    require("Form_ITR1", !!form.Form_ITR1);
    require("FilingStatus", !!form.FilingStatus);
    require("ITR1_IncomeDeductions", !!form.ITR1_IncomeDeductions);
    require("ITR1_TaxComputation", !!form.ITR1_TaxComputation);
    require("TaxPaid", !!form.TaxPaid);
    require("Refund", !!form.Refund);
    require("Verification", !!form.Verification);
  }

  if (formKey === "ITR2") {
    const form = itr.ITR2 as Record<string, unknown>;
    const require = (path: string, present: boolean) => {
      if (!present) errors.push(`ITR-2 is missing required block '${path}'`);
    };
    // ITR-2 wraps PersonalInfo/FilingStatus inside PartA_GEN1, and its tax
    // computation / taxes-paid / refund live inside PartB_TTI.
    const gen = form.PartA_GEN1 as Record<string, unknown> | undefined;
    const personal = gen?.PersonalInfo as Record<string, unknown> | undefined;
    const tti = form.PartB_TTI as Record<string, unknown> | undefined;
    require("Form_ITR2", !!form.Form_ITR2);
    require("PartA_GEN1", !!gen);
    require("PartA_GEN1.PersonalInfo", !!personal);
    require("PartA_GEN1.PersonalInfo.PAN", !!(personal && personal.PAN));
    require("PartA_GEN1.FilingStatus", !!(gen && gen.FilingStatus));
    require("PartB-TI", !!form["PartB-TI"]);
    require("PartB_TTI", !!tti);
    require("PartB_TTI.ComputationOfTaxLiability", !!(tti && tti.ComputationOfTaxLiability));
    require("PartB_TTI.TaxPaid", !!(tti && tti.TaxPaid));
    require("PartB_TTI.Refund", !!(tti && tti.Refund));
    require("ScheduleVIA", !!form.ScheduleVIA);
    require("Verification", !!form.Verification);
  }

  return { valid: errors.length === 0, errors };
}
