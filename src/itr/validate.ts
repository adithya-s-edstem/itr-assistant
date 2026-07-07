import Ajv, { type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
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

/** Minimal shape check used when no official schema is loaded. */
function structuralCheck(payload: unknown): ValidationResult {
  const errors: string[] = [];
  const p = payload as Record<string, unknown> | null;
  if (!p || typeof p !== "object") {
    return { valid: false, errors: ["Payload is not an object"] };
  }
  const itr = p.ITR as Record<string, unknown> | undefined;
  if (!itr) errors.push("Missing top-level 'ITR' key");
  const formKey = itr && (Object.keys(itr)[0] as string | undefined);
  if (itr && !formKey) errors.push("ITR contains no form object");
  return { valid: errors.length === 0, errors };
}
