# `@plainly/rules` — Deterministic Rules Engine

> **Important:** The thresholds in `config/rules.v1.json` are **placeholder values** seeded from public guidelines (ADA 2024, AHA/ACC 2017, ICMR) and are marked `"reviewStatus": "pending_review"`. They **must be reviewed and signed off by a qualified clinician** before production clinical use.

## Design Principles

- **Zero I/O:** No database calls, no network calls, no LLM calls.
- **Deterministic:** Same inputs + same `RuleSetConfig` always produce the exact same `RuleClassification[]` and `ruleId`.
- **No Gaps, No Overlaps:** Every numeric range is contiguous with explicit inclusive/exclusive bounds.

## How a Clinician Reviews & Updates Rules

1. Open `packages/rules/config/rules.v1.json`.
2. Review each rule's `condition` (`min`, `minInclusive`, `max`, `maxInclusive`), `band`, `label`, `source`, and `notes`.
3. Once approved, update `"reviewStatus"` from `"pending_review"` to `"reviewed"`.

## Version Bumps

- Every analysis stored in PostgreSQL records `ruleSetVersion` and `ruleId` for full auditability.
- **Never mutate an already-deployed version in place.** When changing thresholds after release:
  1. Copy `rules.v1.json` to `rules.v2.json` (or bump `"version": "1.1.0"` / `"2.0.0"`).
  2. Update the `RuleSet` seed in `packages/db`.
  3. Run `pnpm --filter @plainly/rules test` to verify boundary, gap/overlap, and snapshot checks.

## Quick CLI Check

```bash
pnpm rules:classify --test FASTING_GLUCOSE --value 126
```
