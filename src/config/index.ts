import type { AssessmentYear, TaxConfig } from "./types";
import { AY_2025_26 } from "./ay2025-26";
import { AY_2026_27 } from "./ay2026-27";

const CONFIGS: Record<AssessmentYear, TaxConfig> = {
  "2025-26": AY_2025_26,
  "2026-27": AY_2026_27,
};

export function getConfig(ay: AssessmentYear): TaxConfig {
  const cfg = CONFIGS[ay];
  if (!cfg) throw new Error(`No tax config for assessment year ${ay}`);
  return cfg;
}

export const SUPPORTED_ASSESSMENT_YEARS = Object.keys(CONFIGS) as AssessmentYear[];

export * from "./types";
