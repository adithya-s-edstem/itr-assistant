# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Convention

- **Every PR** adds at least one entry under the `## [Unreleased]` section below,
  and bumps the `version` field in `package.json` to a valid semver strictly greater
  than the version on `main`. This is enforced in CI by
  `.github/workflows/changelog-semver.yml`.
- **On release**, the accumulated `## [Unreleased]` items are moved under a new
  versioned, dated heading (e.g. `## [0.2.0] - 2026-08-01`) matching the released
  `package.json` version, and a fresh empty `## [Unreleased]` section is left at the top.
- Group entries under the standard change types: `Added`, `Changed`, `Deprecated`,
  `Removed`, `Fixed`, `Security`.

## [Unreleased]

### Added

- CI enforcement (`.github/workflows/changelog-semver.yml`) that fails any pull
  request which does not bump the `package.json` `version` to a strictly greater
  semver than the base branch and add a `CHANGELOG.md` entry.

### Changed

- Rewrote the ITR-1 JSON mapper (`src/itr/mappers/itr1.ts`) to match the official
  ITR-1 schema shape much more closely: split assessee name, reconciled salary
  breakup, per-section Chapter VI-A itemisation, expanded tax-computation and
  TDS/challan schedules, and a verification block. Strengthened the schema-less
  structural check to fail when a required ITR-1 block is missing. (#7)

### Fixed

- 80D and 80G Chapter VI-A deductions are no longer passed through uncapped. 80D
  is now capped at the age-banded statutory limit (₹25,000, or ₹50,000 from age
  60), and 80G is capped at the §80G(4) qualifying limit (10% of gross total
  income). Both caps live in per-AY config (`chapterVIACaps`). Simplifications:
  the single 80D figure is capped by the taxpayer's own age band (no separate
  parents' bucket), and 80G applies only the aggregate qualifying limit (no
  50%/100% donee-category split). (#4)
- ITR-1 mapper no longer misattributes the employer-NPS 80CCD(2) deduction to the
  80TTA/80TTB interest line; it is now itemised as `Section80CCDEmployer` under
  both regimes. (#7)

## [0.1.0] - 2026-07-07

### Added

- Initial offline Indian ITR preparation web app: old-vs-new regime tax computation,
  ITR form selection, and ITR-1 e-filing JSON export.
