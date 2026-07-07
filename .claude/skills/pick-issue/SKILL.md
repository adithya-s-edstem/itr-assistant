---
name: pick-issue
description: Choose the next GitHub issue to work on in the itr-assistant repo. Ranks open issues by priority, skips ones that already have an open PR or a working branch, confirms the referenced files still exist, and reports the chosen issue with a short plan. Use when starting a new unit of work or when the user says "pick an issue" / "what should I work on next".
---

# Pick the next issue

Select one open issue to work on and hand it off with enough context that `work-issue`
can start immediately. Read `.claude/harness/CONVENTIONS.md` first.

## Inputs

- Optional argument: a specific issue number (`/pick-issue 3`) — if given, validate and
  select that one instead of ranking.
- Optional argument: a priority filter (e.g. `high`) — restrict ranking to that band.

## Steps

1. **List candidates.**
   ```bash
   gh issue list --state open --limit 100 \
     --json number,title,labels,body --jsonc
   ```
   (Fall back to a plain `gh issue list` if `--jsonc` is unavailable.)

2. **Filter out work already in flight.** Skip an issue if either is true:
   - An open PR already references it — check
     `gh pr list --state open --json number,title,body,headRefName` for a `Closes #<n>`
     or `#<n>` mention, or a branch named `issue-<n>-*`.
   - A local branch `issue-<n>-*` already exists (`git branch --list "issue-<n>-*"`).

3. **Rank the rest.** Order by priority label: `priority:high` → `priority:medium` →
   `priority:low`. Within a band, prefer:
   - issues that are self-contained (a single-layer engine/config fix) over ones that
     require model + UI + mapper changes,
   - issues that unblock others (e.g. a shared config change) first.
   The five `priority:high` correctness bugs (#1–#5) are the intended starting point
   unless the user says otherwise.

4. **Sanity-check the top pick.** Open the issue body (`gh issue view <n>`) and confirm
   the files/lines it references still exist (Grep/Read). If the issue is stale (code
   moved, already fixed), note that and move to the next candidate.

5. **Report the choice.** Output:
   - the issue number + title + priority,
   - the files it will touch and which layer(s) (engine / config / model / itr / ui),
   - any dependency ("needs age derivation from #2 first"),
   - a one-paragraph implementation sketch,
   - the proposed branch name `issue-<n>-<slug>`.

## Output contract

End with a single clearly-labelled line the orchestrator can parse, e.g.:

```
PICKED: #1 — Section 87A rebate is granted to non-residents (priority:high, tax-engine)
BRANCH: issue-1-nri-87a-rebate
```

If nothing is workable (all open issues have PRs/branches), say so explicitly and stop —
do not invent work.
