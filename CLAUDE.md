# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A **fully-offline, client-only** web app for preparing Indian income tax returns. It computes tax under both the old and new regimes, recommends the cheaper one, picks the applicable ITR form, and generates the e-filing JSON. There is **no server and no backend** — all data lives in the browser (IndexedDB via Zustand `persist`) and never leaves the device. The app prepares a return; filing/e-verification happens on the government portal.

## Commands

```bash
npm run dev        # Vite dev server at http://localhost:5173
npm test           # run the full Vitest suite once
npm run test:watch # watch mode
npm run build      # tsc -b && vite build → dist/
npm run typecheck  # type-check only (tsc -b --noEmit)
```

Run a single test file: `npx vitest run src/engine/slabTax.test.ts`
Run tests matching a name: `npx vitest run -t "surcharge"`

Deployment is automatic: pushing to `main` triggers `.github/workflows/deploy.yml`, which builds and publishes `dist/` to GitHub Pages. Because of that the Vite `base` is `/itr-assistant/` — keep it in sync with the repo/Pages path.

## Architecture

The codebase is deliberately layered so the tax logic is decoupled from React. Data flows one direction: **UI → model (`TaxReturn`) → engine → computation result / ITR JSON.**

- **`src/config/`** — per-Assessment-Year rate tables as plain data (`ay2025-26.ts`, `ay2026-27.ts`), typed by `types.ts`, resolved through `getConfig(ay)` in `index.ts`. **The engine never hardcodes rates, slabs, caps, or dates** — everything comes from these config objects. Adding a new AY = adding a config file + wiring it into `getConfig`.

- **`src/model/return.ts`** — `TaxReturn`, the single serializable input model the whole app revolves around. Plain data, whole-rupee amounts. `emptyReturn(ay)` seeds a blank one. When adding an income/deduction field, this is the source of truth that config, engine, mappers, and UI all key off.

- **`src/engine/`** — **pure, framework-free, unit-tested** tax computation. `computeReturn(ret)` is the entry point: it runs `computeRegime` for both old and new, then recommends the lower-liability regime. The pipeline within a regime is `income heads → Chapter VI-A deductions → slab tax + capital-gains tax → 87A rebate/marginal relief → surcharge → cess → round to ten (§288B)`. Each stage is its own module (`slabTax`, `capitalGains`, `deductions`, `rebate`, `surcharge`, `cess`, `incomeHeads`). Test values are hand-verified against the official IT Dept calculator. **Keep this layer pure — no React, no store, no DOM.**

- **`src/itr/`** — form selection and JSON export. `selectForm(ret)` decides ITR-1/2/3 from the return (business → ITR-3; capital gains beyond the small 112A allowance / multiple or let-out property / income > ₹50L / non-resident → ITR-2; else ITR-1). `buildItrExport` maps the recommended-regime computation to portal JSON. **Only the ITR-1 mapper (`mappers/itr1.ts`) is implemented** — ITR-2/ITR-3 compute correctly but `buildItrExport` throws an "export pending" error for them (build order ITR-1 → ITR-2 → ITR-3). `validate.ts` runs Ajv against an official schema *if one is passed in*; no schema is bundled, so exports are currently unvalidated (see README limitations).

- **`src/store/store.ts`** — Zustand store with IndexedDB persistence (`idbStorage.ts`). Holds three things: `ret` (the `TaxReturn`), `flow` (UI-only interview answers), and `step`. **`FlowState` is intentionally NOT part of `TaxReturn`** — it records which income/deduction kinds the user has, purely to drive which interview screens appear; the engine and model never see it. `update()` deep-merges patches one level deep.

- **`src/ui/interview/`** — a linear guided wizard. `screens.tsx`'s `buildScreens(flow)` constructs the ordered screen list, conditionally inserting detail screens (Salary, Property, Investments, Business, Interest) based on `flow` flags. `App.tsx` renders the current `step` with Back/Continue navigation. `src/ui/helpers/` holds small tested input-assist calculators (HRA, interest, capital-gain) that are UI conveniences separate from the core engine.

## Conventions

- All monetary values are **whole INR** throughout model, config, and engine.
- Dates are ISO `yyyy-mm-dd` strings. Capital-gains rates split on the `rateChangeDate` (23-Jul-2024) from config — `pre`/`post` fields exist because the FY 2024-25 equity rules changed mid-year.
- TypeScript is `strict` with `noUnusedLocals`/`noUnusedParameters` — dead locals/params fail the build.
- Tests live next to the code they cover (`*.test.ts`) and run in the `node` environment.

## Working via the issue harness

`.claude/` holds a skill harness for taking work from issue to merged PR. The known gaps
below (and others) are filed as GitHub issues, labelled by priority (`priority:high` =
silent correctness bug) and area (`tax-engine`, `itr-export`, `testing`). The skills:

- `/pick-issue` — rank open issues, skip ones already covered by a PR/branch, choose one.
- `/work-issue <n>` — branch `issue-<n>-<slug>`, implement in the right layer, add
  hand-verified tests, gate on `typecheck && test && build`, open a PR that `Closes #n`.
- `/review-pr <n>` — tax-aware review (re-derives figures, checks conventions/scope).
- `/fix-review <n>` — address review findings and push.
- `/ship-issue [n|count] [merge]` — orchestrates the above with a bounded review↔fix loop.

`.claude/harness/CONVENTIONS.md` is the source of truth for that *process* (branch/commit/PR
rules, CI gates); this file remains the source of truth for architecture. CI
(`.github/workflows/ci.yml`) runs `typecheck → test → build` on every PR against `main`.

## Known gaps to be aware of (tracked as GitHub issues; see README for full detail)

Basic-exemption shortfall against special-rate capital gains, the separate 15% surcharge cap on 111A/112A gains, and capital-loss set-off / carry-forward are **not** modelled; a loss-making bucket floors at zero. HRA/LTA exemption and Form-16/AIS/broker imports are out of scope. Several silent correctness bugs are also open (e.g. 87A rebate granted to non-residents, senior-citizen basic exemption ignored, employer NPS 80CCD(2) and 80D/80G caps not modelled) — run `gh issue list` for the current backlog. Cross-check computed figures against the official calculator before relying on them.
