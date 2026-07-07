# .claude — issue-shipping harness

Skills that automate the full workflow on this repo: **pick an issue → implement it and
open a PR → review the PR → fix the findings → repeat until approved**.

## Skills

| Skill | Invoke | Does |
|-------|--------|------|
| `pick-issue`  | `/pick-issue [n\|priority]` | Ranks open issues, skips ones with a PR/branch already, picks the next one and reports a plan. |
| `work-issue`  | `/work-issue <n>`           | Branches, implements the fix in the right layer, adds hand-verified tests, runs typecheck+test+build, opens a PR that `Closes #n`. |
| `review-pr`   | `/review-pr <n>`            | Tax-aware review: re-derives figures, checks conventions and test quality, runs the gates, posts an approve/request-changes verdict. |
| `fix-review`  | `/fix-review <n>`           | Applies the requested changes, re-verifies, pushes, replies on the threads. |
| `ship-issue`  | `/ship-issue [n\|count] [merge]` | Orchestrator — runs the four above in sequence with a bounded review↔fix loop. |

Shared process + architectural guardrails live in
[`harness/CONVENTIONS.md`](harness/CONVENTIONS.md); the root `CLAUDE.md` remains the
source of truth for architecture.

## Typical use

- **One issue, hands-off:** `/ship-issue` (picks the highest-priority workable issue and
  takes it to an approved PR, then stops for your merge sign-off).
- **A specific issue:** `/ship-issue 1`
- **A batch:** `/ship-issue 3 issues`
- **Manual, step by step:** `/pick-issue` → `/work-issue 1` → `/review-pr <pr>` →
  `/fix-review <pr>`.

## Design choices

- **CI-gated.** Every skill treats `npm run typecheck && npm test && npm run build` as
  the bar, matching `.github/workflows/ci.yml`.
- **Tax-correctness first.** Reviews re-derive at least one figure by hand against the
  official IT Dept method rather than trusting green tests.
- **Merge stays manual by default.** The orchestrator leaves approved PRs for a human
  unless `merge` is explicitly requested — merging is outward-facing and hard to reverse.
- **Self-review is acknowledged as weaker than independent review;** the harness leans on
  the repo's own `code-review` skill and explicit skepticism to compensate.
