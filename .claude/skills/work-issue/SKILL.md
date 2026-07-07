---
name: work-issue
description: Implement the fix for a chosen GitHub issue in itr-assistant, with tests, then open a PR. Creates a scoped branch, makes the change in the correct layer (engine/config/model/itr/ui), adds hand-verified tests, runs typecheck+test+build, and opens a PR that closes the issue. Use after pick-issue, or when the user says "work on issue N" / "implement #N and raise a PR".
---

# Work an issue → PR

Take one issue number and land a scoped, tested change as a pull request. Read
`.claude/harness/CONVENTIONS.md` and the root `CLAUDE.md` first.

## Input

- Required: the issue number (`/work-issue 1`). If missing, run `pick-issue` first.

## Steps

1. **Load the issue.** `gh issue view <n>` — read the problem, the referenced
   files/lines, and the "Fix sketch" / "Test" notes. Read the actual target files so you
   work from the real code, not the issue's paraphrase.

2. **Start from a clean, current main.**
   ```bash
   git switch main && git pull --ff-only
   git switch -c issue-<n>-<slug>
   ```
   Never work on `main`. If the working tree is dirty, stop and surface it.

3. **Plan the layers.** Decide which layers the fix touches and change them in
   dependency order: `model → config → engine → itr → ui`. Key rules:
   - New rate/cap/threshold/date → add it to `src/config/types.ts` **and every**
     `src/config/ay*.ts`, then read it in the engine. Never hardcode it.
   - Engine stays pure — no React/store/DOM.
   - New model field → thread it through config (if rated), engine, mappers, and the
     relevant interview screen; keep `FlowState` out of `TaxReturn`.
   - Respect the ITR-1 → ITR-2 → ITR-3 mapper build order.

4. **Implement the change.** Keep the diff tight and scoped to this issue only. Match the
   surrounding code's style, naming, and comment density.

5. **Add / update tests** next to the code (`*.test.ts`). For any tax figure, compute the
   expected value **by hand against the official IT Dept calculator method** and show the
   working in a comment above the assertion. Add a regression case that would have caught
   the bug. Update any existing test the change legitimately alters (and say why in the
   PR).

6. **Verify locally — all three must pass:**
   ```bash
   npm run typecheck && npm test && npm run build
   ```
   Fix anything that fails before proceeding. Do not open a PR on red.

7. **Optionally drive the app** if the change has a runtime/UI surface (use the `verify`
   or `run` skill) — a green test suite does not prove the UI wired up correctly.

8. **Commit & push.**
   ```bash
   git add -A
   git commit -m "<imperative subject> (#<n>)"
   git push -u origin issue-<n>-<slug>
   ```

9. **Open the PR** against `main`:
   ```bash
   gh pr create --base main --title "<subject> (#<n>)" --body "<body>"
   ```
   The body must include `Closes #<n>` and follow `.github/pull_request_template.md`.
   Cover: what changed, why (link issue), the typecheck/test/build result, and any tax
   figures hand-verified against the official calculator.

## Output contract

End with:
```
PR: <url> for issue #<n> (branch issue-<n>-<slug>)
CHECKS: typecheck OK / test OK (N tests) / build OK
```
If any check cannot be made green, do **not** open the PR — report the blocker instead.

## Guardrails

- One issue per PR. If you discover an unrelated bug, note it (or file a new issue) —
  don't fold it into this diff.
- Don't weaken or delete a failing test to make CI pass; fix the cause.
- If the issue turns out to be invalid or already fixed, stop and report rather than
  inventing a change.
