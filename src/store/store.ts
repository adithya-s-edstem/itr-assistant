import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AssessmentYear } from "../config/types";
import { emptyReturn, withReturnDefaults, type TaxReturn } from "../model/return";
import { createIdbStorage } from "./idbStorage";

/** A deep-partial patch applied to the return. */
type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/**
 * UI-only interview state. Records which kinds of income/deductions the user
 * said apply to them, so the interview can skip screens that don't. This is
 * deliberately NOT part of TaxReturn — the tax engine and model never see it.
 */
export interface FlowState {
  hasSalary?: boolean;
  hasHouse?: boolean;
  hasInvestments?: boolean;
  hasBusiness?: boolean;
  hasOtherInterest?: boolean;
  wantsDeductions?: boolean;
  /**
   * Raw inputs for the salary screen's exempt-allowance calculators: the HRA
   * helper inputs and the manually-entered "other exempt" (e.g. LTA) figure.
   * These are UI-only calculation aids — the engine never sees them; only the
   * resulting tax-free total is written to `salary.exemptAllowances`. They are
   * persisted here so returning to the salary screen rehydrates the calculators
   * from the real inputs instead of resetting them to zero, which would silently
   * overwrite a stored exemption with a smaller/blank recompute. The `hra` shape
   * mirrors `HraInputs` (kept inline to avoid a store→ui dependency).
   */
  salaryExempt?: {
    useHra?: boolean;
    hra?: { hraReceived: number; rentPaid: number; basicSalary: number; metro: boolean };
    otherExempt?: number;
  };
}

interface ReturnStore {
  ret: TaxReturn;
  flow: FlowState;
  step: number;
  setStep: (step: number) => void;
  setAssessmentYear: (ay: AssessmentYear) => void;
  update: (patch: DeepPartial<TaxReturn>) => void;
  setFlow: (patch: Partial<FlowState>) => void;
  setReturn: (ret: TaxReturn) => void;
  reset: () => void;
}

/** Shallow-merge nested objects one level deep (enough for our flat-ish model). */
function mergeReturn(base: TaxReturn, patch: DeepPartial<TaxReturn>): TaxReturn {
  const next = { ...base } as TaxReturn;
  for (const key of Object.keys(patch) as (keyof TaxReturn)[]) {
    const value = patch[key];
    if (value && typeof value === "object" && !Array.isArray(value)) {
      (next[key] as object) = { ...(base[key] as object), ...(value as object) };
    } else if (value !== undefined) {
      (next[key] as unknown) = value;
    }
  }
  return next;
}

export const useReturnStore = create<ReturnStore>()(
  persist(
    (set) => ({
      ret: emptyReturn("2026-27"),
      flow: {},
      step: 0,
      setStep: (step) => set({ step }),
      setAssessmentYear: (ay) =>
        set((s) => ({ ret: { ...s.ret, assessmentYear: ay } })),
      update: (patch) => set((s) => ({ ret: mergeReturn(s.ret, patch) })),
      setFlow: (patch) => set((s) => ({ flow: { ...s.flow, ...patch } })),
      setReturn: (ret) => set({ ret }),
      reset: () => set((s) => ({ ret: emptyReturn(s.ret.assessmentYear), flow: {}, step: 0 })),
    }),
    {
      name: "itr-return",
      storage: createIdbStorage<ReturnStore>(),
      partialize: (s) => ({ ret: s.ret, flow: s.flow, step: s.step }) as ReturnStore,
      // Backfill defaults for any TaxReturn field missing from an older persisted
      // return (e.g. `broughtForwardCapitalLosses`, added later) so returning users
      // rehydrate into a complete model rather than one with `undefined` holes.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ReturnStore>;
        return { ...current, ...p, ret: withReturnDefaults(p.ret) };
      },
    },
  ),
);
