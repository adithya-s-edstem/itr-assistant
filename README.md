# ITR Assistant

A **personal, fully-offline** web app for preparing Indian income tax returns. It
computes your tax under **both the old and new regimes**, recommends the cheaper one,
picks the correct **ITR form**, and generates the **ITR JSON** you upload manually at
[incometax.gov.in](https://incometax.gov.in).

Everything runs in your browser. Your financial data is stored locally (IndexedDB)
and **never leaves your device** — there is no server and no account.

The persisted return is **encrypted at rest** (AES-256-GCM) rather than stored in
plaintext. By default the app uses a per-install random key kept in a separate
browser storage area, which keeps your PAN/DOB/income out of the IndexedDB store and
defeats casual inspection, but does **not** protect against someone who can read your
entire browser profile. For real protection on a shared machine, an opt-in passphrase
(PBKDF2-derived key, never stored) can be supplied via `setStoragePassphrase()`; the
in-app prompt for it is not built yet. See the threat-model note in
`src/store/idbStorage.ts`.

> **This tool prepares a return; it does not file it.** Submission and e-verification
> (Aadhaar OTP / EVC) happen on the government portal. It is an aid, not a substitute
> for professional advice on complex cases.

## Running it

Built with **React + Vite+** (`vite-plus`) on **TypeScript 6**; the tax engine is
tested with **Vitest**.

```bash
npm install
npm run dev       # start the app (http://localhost:5173)
npm test          # run the tax-engine test suite
npm run build     # production build into dist/
```

## What it supports

- **Assessment years:** AY 2025-26 (FY 2024-25) and AY 2026-27 (FY 2025-26), fully
  data-driven in `src/config/ay*.ts`.
- **Regimes:** old vs new, with slabs, standard deduction, Section 87A rebate
  (incl. marginal relief), surcharge (incl. marginal relief), and 4% cess.
- **Income heads:** salary, house property (SOP/LOP), capital gains (111A / 112A /
  112 with the 23-Jul-2024 rate split), business/profession (incl. presumptive),
  and other sources.
- **Chapter VI-A deductions:** 80C, 80CCD(1B), 80D, 80TTA, 80G and others (old regime).
- **Installable & offline-first:** a service worker + web app manifest precache the
  app shell, so after the first visit it loads with no network and can be installed
  as a standalone app.
- **Form selection:** ITR-1 (Sahaj), ITR-2, ITR-3.
- **JSON export:** implemented for **ITR-1**. ITR-2 / ITR-3 compute correctly and
  show a clear "export pending" message (build order: ITR-1 → ITR-2 → ITR-3).

## Architecture

```
src/
  config/    per-AY rate tables (data only — the engine never hardcodes rates)
  engine/    PURE, tested tax computation (slabs, rebate, surcharge, cess, CG)
  model/     the taxpayer's return data model
  itr/       form selection, JSON mappers, schema validation
  store/     Zustand state + IndexedDB persistence
  ui/        the guided wizard (setup → income → deductions → taxes → compare → export)
```

The tax engine is independent of the UI and covered by unit tests with values
hand-verified against the official IT Dept calculator.

## Known limitations (verify before relying on it)

These are deliberate simplifications, called out so you know what to double-check:

1. **Official JSON schema not bundled.** The ITR-1 export mirrors the shape of the
   portal's JSON schema but is **not validated against the official schema**. Before
   uploading, download the current schema from the portal into `src/itr/schema/`,
   pass it to `validateItrJson`, and reconcile field names. Always test-upload to the
   portal's offline utility first.
2. **Surcharge cap on 111A/112A gains.** Surcharge on these gains is separately capped
   at 15%; only the whole-return new-regime 25% cap is modelled so far.
3. **Capital-loss carry-forward is not tracked per vintage.** Within-year set-off and
   brought-forward set-off are modelled (short-term losses against any capital gain,
   long-term against long-term only), and the unabsorbed balance is reported to carry
   forward. But the eight-year expiry is not tracked per year — you re-enter the running
   brought-forward balance yourself, and losses of other heads are not carried here.
4. **No automated imports.** Form-16 / AIS / broker figures are entered manually —
   there is no import. Exempt allowances (HRA, LTA) are user-provided too, though the
   salary flow now surfaces an HRA exemption calculator (`src/ui/helpers/hra.ts`) that
   works out the tax-free HRA slice from basic pay, HRA received, rent and metro flag;
   LTA and other exempt allowances stay manual entry.

Cross-check every computed figure against the official IT Dept tax calculator before
filing.
