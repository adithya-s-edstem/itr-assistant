# Harness conventions (shared)

Every skill in this harness (`pick-issue`, `work-issue`, `review-pr`, `fix-review`,
`ship-issue`) must honour these. They encode the rules from the root `CLAUDE.md` plus
the mechanics of this repo's issue → PR → review loop. Read `CLAUDE.md` too — it is the
source of truth for architecture; this file is the source of truth for *process*.

## Repo facts

- Remote: `origin` → `adithya-s-edstem/itr-assistant`. Default branch: `main`.
- Package manager: npm. Node 20 in CI.
- CI (`.github/workflows/ci.yml`) runs on every PR against `main`:
  `npm run typecheck` → `npm test` → `npm run build`. **A PR is not shippable until all
  three pass locally**, because CI will block it otherwise.
- A second workflow (`.github/workflows/changelog-semver.yml`) also runs on every PR
  against `main` and **fails the PR** unless it (a) bumps `package.json` `version` to a
  valid semver strictly greater than the base branch's version, and (b) modifies
  `CHANGELOG.md`. So every PR must bump the version and add a `## [Unreleased]` entry.
- `gh` CLI is authenticated. Use it for all issue/PR operations.
- Issues use labels: `priority:high` (silent correctness bug), `priority:medium`
  (blocks core export flow / important coverage), `priority:low` (documented
  simplification / minor), plus area labels `tax-engine`, `itr-export`, `testing`, and
  the built-in `bug` / `enhancement`.

## Architectural guardrails (from CLAUDE.md — do not violate)

1. **The engine layer (`src/engine/`) is pure.** No React, no store, no DOM imports.
   Tax logic lives here and is unit-tested.
2. **The engine never hardcodes rates, slabs, caps, thresholds, or dates.** Every such
   value comes from `src/config/ay*.ts`. If a fix needs a new rate/cap, add it to the
   config type (`src/config/types.ts`) and every AY config file — never inline it.
3. **`TaxReturn` (`src/model/return.ts`) is the single input model.** Adding an
   income/deduction field means touching model → config (if rated) → engine → itr
   mappers → UI, in that order.
4. **`FlowState` is UI-only** and must never leak into `TaxReturn` or the engine.
5. All monetary values are **whole INR**. Dates are ISO `yyyy-mm-dd` strings.
6. Tests live next to the code they cover (`*.test.ts`) and run in the `node` env.
   Engine test values are **hand-verified against the official IT Dept calculator** —
   never invent expected numbers; compute them by hand and show the working in a comment.
7. TypeScript is `strict` with `noUnusedLocals`/`noUnusedParameters` — dead code fails
   the build.
8. ITR JSON mapper build order is **ITR-1 → ITR-2 → ITR-3**. Don't start ITR-3 before
   ITR-2 exists.

## Branch & commit conventions

- Branch name: `issue-<number>-<short-slug>` (e.g. `issue-1-nri-87a-rebate`).
- Never commit directly to `main`. Always branch first.
- Commit message: imperative subject referencing the issue, e.g.
  `Deny 87A rebate to non-residents (#1)`.
- One issue → one branch → one PR. Keep the diff scoped to that issue.
- Do **not** use `--no-verify` or skip hooks.

## PR conventions

- Open PRs against `main` with `gh pr create`.
- The PR body **must** contain a `Closes #<number>` line so merging auto-closes the issue.
- Follow `.github/pull_request_template.md` if present.
- PR body should state: what changed, why (link the issue), how it was verified
  (typecheck/test/build output), and any tax figures hand-verified against the official
  calculator.

## Definition of done for any code change

- [ ] `npm run typecheck` clean
- [ ] `npm test` green (existing tests still pass + new tests for the change)
- [ ] `npm run build` succeeds
- [ ] New/changed tax numbers are hand-verified against the official IT Dept calculator
- [ ] Change stayed within its layer (engine stayed pure, no hardcoded rates, etc.)
- [ ] `package.json` `version` bumped and a `CHANGELOG.md` `## [Unreleased]` entry added
      (enforced by `.github/workflows/changelog-semver.yml`)
