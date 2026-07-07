---
name: ship-issue
description: End-to-end automation for itr-assistant — pick an issue (or take a given number), implement it and open a PR, review the PR, fix the findings, and loop review↔fix until it's approved, then report (and merge only if explicitly authorized). Orchestrates the pick-issue → work-issue → review-pr → fix-review skills. Use when the user says "automate everything", "ship the next issue", "run the whole loop", or gives a batch count.
---

# Ship an issue (orchestrator)

Drive the full issue → PR → review → fix → approved loop by composing the other harness
skills. Read `.claude/harness/CONVENTIONS.md` first.

## Inputs

- No arg → pick the next issue automatically.
- A number (`/ship-issue 1`) → ship that specific issue.
- A count (`/ship-issue 3 issues` or "ship the next 3") → repeat the whole loop for that
  many issues, one PR each, sequentially.
- `merge` keyword → after approval, merge the PR (see the merge gate below).

## The loop (per issue)

1. **Pick** — if no issue number was given, run **`pick-issue`**. If it reports nothing
   workable, stop and say so. Capture the `PICKED:` / `BRANCH:` lines.

2. **Work** — run **`work-issue`** on the chosen number. It branches, implements, tests,
   and opens the PR. Capture the `PR:` url and `CHECKS:` line. If it reports a blocker
   instead of a PR, stop this issue and report — do not open a broken PR.

3. **Review** — run **`review-pr`** on the new PR. Capture the `REVIEW: … VERDICT=…` line.

4. **Fix ↔ Review loop** — while the verdict is `REQUEST_CHANGES`:
   - run **`fix-review`** on the PR,
   - run **`review-pr`** again.
   Cap at **3 rounds**. If still not approved after 3, stop and escalate to the user with
   a summary of the sticking point — do not loop forever or lower the bar to force an
   approve.

5. **Merge gate** — default is **do not merge**. Only merge if the user explicitly passed
   `merge` (or later says so) AND the verdict is `APPROVE` AND CI on the PR is green
   (`gh pr checks <n>`). Merging is outward-facing and hard to reverse, so when unsure,
   leave it for the user. If authorized:
   ```bash
   gh pr checks <n>            # confirm green first
   gh pr merge <n> --squash --delete-branch
   ```

6. **Report** the outcome for this issue (see contract) and, in batch mode, continue to
   the next.

## Output contract

Per issue, emit a compact status block:
```
── Issue #<n>: <title>
   PR:       <url>
   Checks:   typecheck/test/build OK
   Review:   APPROVE after <k> fix round(s)
   Merged:   no (awaiting your sign-off)  |  yes (squashed)
```
At the end, a one-line roll-up: `Shipped N/M issues; PRs awaiting merge: #…`.

## Guardrails & judgement

- **Self-review is weaker than independent review.** Run `review-pr` with genuine
  skepticism (especially on tax numbers) rather than rubber-stamping your own work.
  Surface residual risk in the report even when approving.
- Respect issue dependencies (e.g. senior 80TTB #5 depends on age derivation from #2) —
  in batch mode, order the queue so prerequisites ship first, or note the blocker and
  skip.
- One issue → one branch → one PR. Never batch multiple issues into one PR.
- Never bypass CI, weaken tests, or `--no-verify`. If the gates can't go green, stop and
  report.
- Default to NOT merging. Prefer leaving approved PRs for the user unless merge was
  explicitly authorized.
- If anything is genuinely ambiguous (which issue, whether to merge), ask — but prefer
  sensible defaults (pick highest-priority workable issue; don't merge) over stalling.
