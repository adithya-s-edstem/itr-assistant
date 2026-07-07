---
name: fix-review
description: Address the review findings on an itr-assistant PR — apply each requested change, re-run typecheck+test+build, push, and reply to the review threads. Use after review-pr returns REQUEST_CHANGES, or when the user says "fix the review comments on PR N".
---

# Fix review findings

Resolve the outstanding review on one PR until it can be approved. Read
`.claude/harness/CONVENTIONS.md` first.

## Input

- Required: the PR number (`/fix-review 12`).

## Steps

1. **Collect the findings.**
   ```bash
   gh pr view <n> --json number,headRefName,reviews,comments
   gh api repos/adithya-s-edstem/itr-assistant/pulls/<n>/comments   # inline review comments
   ```
   Build a checklist of every blocking finding. Include unresolved findings from earlier
   rounds, not just the latest.

2. **Check out the branch.**
   ```bash
   git fetch origin <headRefName> && git switch <headRefName>
   ```

3. **Address each finding** in the correct layer, honouring the same guardrails as
   `work-issue` (engine pure, rates in config for every AY, whole INR, tests next to
   code, scope limited to this issue). If a finding is a genuine tax-correctness fix,
   add/adjust a hand-verified test that captures it.

4. **If you disagree with a finding**, don't silently ignore it — reply on the thread
   with the reasoning and either propose an alternative or ask for a decision. Only skip
   a finding after that exchange.

5. **Re-verify — all three green:**
   ```bash
   npm run typecheck && npm test && npm run build
   ```

6. **Commit & push** (append to the same branch/PR; do not force-push over others' work
   unless rebasing your own):
   ```bash
   git add -A
   git commit -m "Address review: <short summary> (#<n>)"
   git push
   ```

7. **Reply on the threads.** For each finding, reply on its comment noting how it was
   addressed (or why not). Then leave a summary comment:
   `gh pr comment <n> --body "Addressed review: <checklist of what changed>"`.

## Output contract

End with:
```
FIXED: #<n>  ADDRESSED=<count>/<total>  CHECKS: typecheck OK / test OK / build OK
```
List any finding you deliberately did not act on and why.

## Guardrails

- Don't make CI pass by weakening tests or narrowing assertions — fix the underlying
  cause.
- Keep the diff scoped to the review; don't fold in new features.
- After pushing, the PR is ready for another `review-pr` pass.
