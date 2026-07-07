# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Convention

- **Every PR** bumps the `version` field in `package.json` to a valid semver strictly
  greater than the version on `main`, and adds a new versioned, dated heading at the
  top of the log (e.g. `## [0.2.0] - 2026-08-01`) matching that `package.json` version,
  with at least one entry describing the change. This is enforced in CI by
  `.github/workflows/changelog-semver.yml`.
- Group entries under the standard change types: `Added`, `Changed`, `Deprecated`,
  `Removed`, `Fixed`, `Security`.

## [0.1.16] - 2026-07-07

### Changed

- Migrated the build/test toolchain to Vite+ (`vite-plus`, aliased `vp`) and upgraded
  to TypeScript 6; npm scripts now wrap the `vp` commands and `vp check` runs
  type-aware format + lint + type-check. Oxfmt formats app code while prose, the
  `.claude/` harness, and `dist/` are left unformatted.
- Added a Vite+ pre-commit git hook (`.vite-hooks/pre-commit` → `vp staged`) that
  runs `vp check --fix` on staged app code; the `staged` globs live in
  `vite.config.ts`. Run `vp config` once after cloning to install it.
- Documented the new toolchain in `CLAUDE.md` and `README.md`.

## [0.1.15] - 2026-07-07

### Fixed

- Surcharge marginal relief now peels capital gains back to the crossed threshold in
  the tax-at-threshold baseline (#48). Previously the baseline held the **full** actual
  special-rate CG tax (both the capped 111A/112A pool and the 112 pool), so when
  capital gains — not slab income — were the marginal income crossing a surcharge
  threshold, the CG tax cancelled between the actual tax and the baseline and the
  incremental tax on the above-threshold CG was never credited, silently over-charging
  surcharge. The baseline now reduces the CG pool by the gain that sits above the
  threshold (`totalCg − min(totalCg, threshold − slabIncome)`), valued at the marginal
  CG rate (highest-rate lots first, matching the set-off convention). This corrects the
  #11 convention: e.g. 50L slab + 1L §112 gain now nets ₹87,500 surcharge (was ₹1,00,000),
  and the #45 case (1Cr slab + 1,00,50,000 §111A gain) nets ₹7,27,000 (was ₹7,38,500),
  both matching the official calculator. `computeCapitalGains` now exposes the surviving
  `specialRateLots` (`src/engine/capitalGains.ts`) that `computeSurcharge`
  (`src/engine/surcharge.ts`) consumes for the peel-back.

## [0.1.14] - 2026-07-07

### Fixed

- Three correctness bugs surfaced by post-merge review of #41 and #43 (#45):
  - **HRA/LTA exemption no longer reduces new-regime salary.** `salaryIncome`
    subtracted `salary.exemptAllowances` under both regimes, but HRA (§10(13A)) and
    LTA (§10(5)) are withdrawn under the new regime (§115BAC). It is now subtracted
    only in the old regime, mirroring professional tax. Previously the new-regime tax
    was understated for anyone claiming HRA/LTA, which could also flip the
    recommended regime. The ITR export mapper (`salaryBreakup`) is gated the same
    way, so the exported ScheduleS/ITR1_IncomeDeductions no longer claims a
    disallowed exemption and reconciles with the engine's salary figure
    (`src/engine/incomeHeads.ts`, `src/itr/mappers/shared.ts`).
  - **Marginal relief now applies when capital gains push income across a surcharge
    threshold.** The tax-at-threshold baseline valued slab tax on the full threshold;
    when the excess over the threshold is capital gains (slab income below the
    threshold) this invented phantom slab tax and denied relief, creating a cliff
    where a little more income raised tax by more than the income. The baseline now
    values slab tax on `min(taxableNormal, threshold)`
    (`src/engine/surcharge.ts`, `src/engine/computeReturn.ts`).
  - **Salary screen no longer wipes a stored HRA exemption on revisit.** The HRA
    helper's raw inputs and the manual "other exempt" figure are now persisted in
    UI-only `FlowState` (`flow.salaryExempt`) and rehydrated on mount, so returning
    to the screen recomputes from the real inputs instead of resetting to zero and
    silently overwriting `salary.exemptAllowances` (also fixes the stale HRA figure
    shown on revisit) (`src/store/store.ts`, `src/ui/interview/SalaryScreen.tsx`).

## [0.1.13] - 2026-07-07

### Added

- Capital-loss set-off and carry-forward (#18). Capital losses are no longer floored
  and discarded: within the year a short-term loss (§111A) is set off against any
  capital gain and a long-term loss (§112/§112A) against long-term gains only, then
  losses **brought forward** from prior years are applied under the same rules
  (current-year first, highest-taxed gain first). Any unabsorbed balance is reported
  as `carryForward` on the capital-gains result for future years. The ₹1.25L 112A
  annual exemption is applied before losses are consumed (so the free allowance is
  never spent on gains a loss could cover), and set-off composes with the issue-16
  basic-exemption band. New `broughtForwardCapitalLosses` field on `TaxReturn`
  (`src/model/return.ts`), engine set-off in `src/engine/capitalGains.ts`
  (threaded through `src/engine/computeReturn.ts`), a brought-forward-loss input on
  the investments screen and a carry-forward note on the result screen
  (`src/ui/interview/InvestmentsScreen.tsx`, `ResultScreen.tsx`). The eight-year
  expiry is not tracked per vintage — the running brought-forward balance is
  re-entered each year; the README known-limitation is refined accordingly.
  Adding a new `TaxReturn` field also required a persist backfill: the store's
  `merge` now runs `withReturnDefaults` (`src/model/return.ts`) so returns saved
  before this field rehydrate into a complete model instead of one with an
  `undefined` hole (`src/store/store.ts`).

## [0.1.12] - 2026-07-07

### Fixed

- A resident's unused basic-exemption band is now set off against special-rate
  capital gains (#16). When slab-rate income falls below the basic exemption, the
  shortfall shelters the special-rate gains before the special rate is applied —
  provisos to §111A(1)/§112(2)/§112A(4). The band comes from the applicable slab
  set (so the senior/super-senior uplifts flow through) and is applied to the
  highest-taxed gains first; it reduces only the capital-gains *tax*, leaving total
  income (and the surcharge/rebate thresholds) at the full gain. Non-residents get
  no such adjustment. Previously special-rate gains were always taxed in full,
  overstating tax for low-normal-income taxpayers with capital gains
  (`src/engine/capitalGains.ts`, `src/engine/computeReturn.ts`). The corresponding
  README known-limitation is removed accordingly.

## [0.1.11] - 2026-07-07

### Added

- Backfilled focused unit tests for previously untested engine and ITR modules
  (`src/engine/rebate.test.ts`, `src/engine/incomeHeads.test.ts`,
  `src/engine/cess.test.ts`, `src/itr/export.test.ts`). They cover the 87A rebate
  (granted below the limit, denied above and to non-residents) and its marginal-relief
  branch; the per-head income calculations (salary standard deduction per regime,
  house-property 30% deduction / SOP-vs-LOP / interest, business loss preserved, and
  the §71 salary-protected set-off); the cess rate on (tax + surcharge); and
  `buildItrExport`'s form routing (ITR-1/ITR-2 payloads and the ITR-3 "export pending"
  throw). All assert current behaviour with hand-verified arithmetic. (#15)

## [0.1.10] - 2026-07-07

### Changed

- Surfaced the HRA exemption calculator in the salary interview and made the
  manual-entry scope explicit (`src/ui/interview/SalaryScreen.tsx`, new
  `src/ui/helpers/exemptAllowances.ts` wiring helper + test). The salary screen now
  states up front that Form 16 / AIS / bank / broker figures are entered manually
  (no automated import) and that HRA/LTA exemptions are user-provided; the existing
  `hraExemption` aid (`src/ui/helpers/hra.ts`) computes the tax-free HRA slice, and a
  new "other tax-free allowances (e.g. LTA)" field is combined with it into the single
  `salary.exemptAllowances` figure. UI-only — the engine and `TaxReturn` model are
  unchanged. README limitation #5 refined accordingly. (#19)

## [0.1.9] - 2026-07-07

### Fixed

- Surcharge on capital gains is now correct for high-income taxpayers (#11, #17).
  The surcharge attributable to STCG u/s 111A and LTCG u/s 112A is separately capped
  at 15% under both regimes (new `cgSurchargeCap` in config), while normal slab tax
  and LTCG u/s 112 on other assets keep following the normal bands and the existing
  whole-return cap. Previously only the whole-return new-regime 25% cap was modelled,
  over-surcharging 111A/112A gains. Additionally, the marginal-relief "tax at the
  crossed threshold" baseline now includes the special-rate capital-gains tax (all of
  111A + 112A + 112) instead of only the slab tax, so marginal relief is no longer
  overstated when capital gains push income past a surcharge threshold
  (`src/engine/surcharge.ts`, `src/engine/computeReturn.ts`, `src/config/types.ts`,
  `src/config/ay2025-26.ts`, `src/config/ay2026-27.ts`).

## [0.1.8] - 2026-07-07

### Changed

- Deploy to GitHub Pages only on release (#40). The deploy workflow
  (`.github/workflows/deploy.yml`) now triggers on `release: [published]` instead of
  every push to `main`, and the `vars.deploy == '1'` gate was removed so a published
  release deploys unconditionally. `workflow_dispatch` is retained for manual runs.

## [0.1.7] - 2026-07-07

### Fixed

- Business losses are no longer silently dropped and now route to the correct form
  (`src/engine/incomeHeads.ts`, `src/engine/computeReturn.ts`, `src/itr/selectForm.ts`).
  A non-presumptive business loss (negative net profit) was floored to zero, and
  `selectForm` only chose ITR-3 for a positive net profit. Now: any business activity
  (a loss, a profit, or any presumptive declaration) selects **ITR-3**; and a business
  loss is set off under §71 against the non-salary normal-income heads (house property
  and other sources) only — salary is protected, matching §71(2A). Set-off against
  special-rate capital gains and carry-forward u/s 72 of any unabsorbed loss are
  deliberately not modelled (the unabsorbed remainder is dropped, never reducing
  salary). Hand-verified tests added. (#9)

## [0.1.6] - 2026-07-07

### Security

- Encryption-at-rest for the persisted return in IndexedDB (`src/store/idbStorage.ts`
  + new `src/store/crypto.ts`). The Zustand `persist` blob (PAN, DOB, income) is now
  written as an AES-256-GCM envelope instead of plaintext. The key comes from one of
  two tiers, both honest about their limits: an opt-in user passphrase (PBKDF2-SHA256,
  never persisted — the only tier that resists a determined local attacker; the UI
  prompt is a separate product decision and the `setStoragePassphrase()` hook is
  ready for it), or, by default, a per-install random 256-bit key held in localStorage
  (a different storage area from the ciphertext) that keeps plaintext out of the
  IndexedDB store and defeats casual inspection but not a full-profile read. Legacy
  plaintext is detected on read and transparently re-encrypted on the next write, so
  existing users neither crash nor lose data. Round-trip, wrong-key, fresh-IV and
  tamper-detection unit tests added in `src/store/crypto.test.ts`. (#14)

## [0.1.5] - 2026-07-07

### Fixed

- The engine now exposes the allowed per-section Chapter VI-A breakdown
  (`comp.income.chapterVIABreakdown`: 80C / 80CCD(1B) / 80D / 80G / 80CCD(2) /
  interest / other / total) via the new `chapterVIABreakdown` helper. The ITR-1
  and ITR-2 mappers consume it directly for the `DeductUndChapVIA` (allowed) lines
  instead of re-deriving caps and backing the 80TTA/80TTB interest out of the
  total. This removes the mapper-vs-engine drift where an over-cap 80D/80G (or
  80CCD(2)) claim made the per-section values disagree with the capped
  `TotalChapVIADeductions` and silently inflated the interest line. (#36)

## [0.1.4] - 2026-07-07

### Added

- ITR-2 JSON export (`src/itr/mappers/itr2.ts`), wired into `buildItrExport` so
  returns with capital gains, more than one / let-out house property, total income
  over Rs 50 lakh, or non-resident status now produce a downloadable file instead
  of throwing. Includes Schedule S / HP / CG / OS / VIA, Part B-TI and Part B-TTI,
  all reconciled with the engine computation, plus a structural check for the
  ITR-2 blocks. Shared mapper helpers were extracted to `src/itr/mappers/shared.ts`
  and reused by the ITR-1 mapper. ITR-3 still reports a clear "pending" error
  because the data model does not yet carry business schedules. (#6)

## [0.1.3] - 2026-07-07

### Fixed

- 80D and 80G Chapter VI-A deductions are no longer passed through uncapped. 80D
  is now capped at the age-banded statutory limit (₹25,000, or ₹50,000 from age
  60), and 80G is capped at the §80G(4) qualifying limit (10% of gross total
  income). Both caps live in per-AY config (`chapterVIACaps`). Simplifications:
  the single 80D figure is capped by the taxpayer's own age band (no separate
  parents' bucket), and 80G applies only the aggregate qualifying limit (no
  50%/100% donee-category split). (#4)

## [0.1.2] - 2026-07-07

### Changed

- Rewrote the ITR-1 JSON mapper (`src/itr/mappers/itr1.ts`) to match the official
  ITR-1 schema shape much more closely: split assessee name, reconciled salary
  breakup, per-section Chapter VI-A itemisation, expanded tax-computation and
  TDS/challan schedules, and a verification block. Strengthened the schema-less
  structural check to fail when a required ITR-1 block is missing. (#7)

### Fixed

- ITR-1 mapper no longer misattributes the employer-NPS 80CCD(2) deduction to the
  80TTA/80TTB interest line; it is now itemised as `Section80CCDEmployer` under
  both regimes. (#7)

## [0.1.1] - 2026-07-07

### Added

- CI enforcement (`.github/workflows/changelog-semver.yml`) that fails any pull
  request which does not bump the `package.json` `version` to a strictly greater
  semver than the base branch and add a `CHANGELOG.md` entry.

## [0.1.0] - 2026-07-07

### Added

- Initial offline Indian ITR preparation web app: old-vs-new regime tax computation,
  ITR form selection, and ITR-1 e-filing JSON export.
