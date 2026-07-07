---
name: review-pr
description: Review an open PR in itr-assistant for tax correctness, repo-convention adherence, test coverage, and scope. Checks the engine stayed pure and rates aren't hardcoded, verifies claimed tax figures, runs the checks, and posts a verdict (approve or request-changes) with actionable findings. Use after work-issue, or when the user says "review PR N" / "review this PR".
---

# Review a PR

Give a rigorous, tax-aware review of one pull request and leave a clear verdict. Read
`.claude/harness/CONVENTIONS.md` and `CLAUDE.md` first.

## Input

- Required: the PR number (`/review-pr 12`). Default to the PR just opened if the
  orchestrator passes it.

## Steps

1. **Load the PR.**
   ```bash
   gh pr view <n> --json number,title,body,headRefName,files,additions,deletions
   gh pr diff <n>
   ```
   Read the linked issue too (`gh issue view` on the `Closes #N`) so you can judge whether
   the change actually solves the reported problem.

2. **Run the repo's own reviewer.** Invoke the `code-review` skill on the PR diff for
   correctness/simplification/efficiency findings. Treat its output as input to — not a
   replacement for — the tax-specific review below.

3. **Check out and verify.** Fetch the branch and run the gates yourself; never trust the
   PR description's claim of green:
   ```bash
   git fetch origin <headRefName> && git switch <headRefName>
   npm run typecheck && npm test && npm run build
   ```

4. **Review against these dimensions** (most important first):
   - **Tax correctness.** Does it implement the actual rule from the issue? Re-derive at
     least one representative figure by hand against the official IT Dept method and
     compare to the test's expected value. Check boundary cases (threshold exactly hit,
     zero income, loss floored, pre/post 23-Jul-2024 split, resident vs non-resident,
     senior age bands).
   - **Convention adherence.** Engine still pure (no React/store/DOM)? No hardcoded
     rate/cap/threshold/date — is it in config for **every** AY? Whole-INR amounts? ISO
     dates? `FlowState` kept out of `TaxReturn`? Mapper build order respected?
   - **Test quality.** Is there a regression test that would fail without the fix? Are
     expected numbers hand-verified (working shown), not reverse-engineered from the
     code? Were existing tests weakened/deleted to pass?
   - **Scope.** Diff limited to this issue? No unrelated churn.
   - **Correctness of the PR mechanics.** Body has `Closes #<n>`? Branch named correctly?

5. **Post the review.** Use inline comments for line-specific issues and a summary via
   `gh pr review`:
   - Nothing blocking → `gh pr review <n> --approve --body "<summary>"`
   - Issues found → `gh pr review <n> --request-changes --body "<numbered findings>"`
   Each finding must be actionable: file:line, what's wrong, and the concrete fix.
   Rank findings blocking-first.

## Output contract

End with one machine-readable line:
```
REVIEW: #<n> VERDICT=APPROVE            (nothing blocking)
REVIEW: #<n> VERDICT=REQUEST_CHANGES  BLOCKING=<count>  (see comments)
```
Plus a short prose summary of the top findings.

## Guardrails

- Be a skeptic on tax numbers specifically — a plausible-looking figure that doesn't
  match the official calculator is the exact failure mode this repo exists to prevent.
- Don't approve on green CI alone; correctness of the *rule* matters more than passing
  tests the author also wrote.
- Don't rewrite the code yourself here — that's `fix-review`'s job. Review only.
