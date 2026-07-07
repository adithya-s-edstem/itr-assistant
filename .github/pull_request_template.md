## Summary

<!-- What does this PR change, and why? -->

## Related issue

<!-- e.g. Closes #123 -->

## Type of change

- [ ] Bug fix
- [ ] New feature (income/deduction field, new AY, new ITR form, etc.)
- [ ] Tax-logic change (rates, slabs, surcharge, rebate, form selection)
- [ ] Refactor / tooling / docs
- [ ] Other

## Tax-correctness checklist

<!-- Skip any that don't apply, but be honest about what you verified. -->

- [ ] The engine still reads all rates/slabs/caps/dates from `src/config/` — nothing hardcoded.
- [ ] New/changed computations are cross-checked against the official IT Dept calculator.
- [ ] Added or updated tests alongside the code (`*.test.ts`) with hand-verified values.
- [ ] Monetary values are whole INR; dates are ISO `yyyy-mm-dd`.
- [ ] The engine layer stays pure (no React, store, or DOM).

## Verification

```
# paste the output of:
npm test
npm run typecheck
npm run build
```

## Notes for reviewers

<!-- Anything worth calling out: known gaps, follow-ups, edge cases. -->
