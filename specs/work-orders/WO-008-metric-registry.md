# WO-008: Metric definitions registry

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-008 | v1, launch-critical | M1 | WO-002 | one session (can run in parallel with WO-007) |

## Goal
A versioned, immutable registry of plain-language metric definitions in `packages/schema/metrics/`, validated in CI, locked once published, mirrored into each tenant's `metric_def` table, and rendered to `docs/metric-definitions.md`. No metric can be displayed without an entry.

## Context and dependencies
- Read: `DATA-MODEL.md` §4.8, §6; `ARCHITECTURE.md` §6.2.

## Scope
**In:** JSON Schema for definitions; typed formula language; seed definitions (v1 of each, list below); loader; `published.lock.json` and `pnpm metrics:check`; tenant mirror job; docs generator; ADR-0012.
**Out:** computation (WO-009); tenant targets UI (WO-011).

## Files and modules to create
- `packages/schema/metrics/metric.schema.json`
- `packages/schema/metrics/<id>@1.json` for each seed metric
- `packages/schema/metrics/published.lock.json`
- `packages/metrics/src/registry.ts`, `formula.ts`, `mirror.ts`, `docs.ts`
- `scripts/metrics-check.ts`
- `infra/migrations/tenant/0003_metric_def.sql`
- `docs/metric-definitions.md` (generated), `docs/adr/0012-versioned-metric-definitions.md`

## Interfaces and types
```ts
export type Filter = { field: string; op: 'eq' | 'in' | 'gte' | 'lte' | 'between' | 'is_null' | 'not_null'; value?: unknown };
export type MetricFormula =
  | { kind: 'sum'; recordType: RecordType; field: 'amount_minor' | `attr.${string}`; filter?: Filter[] }
  | { kind: 'count'; recordType: RecordType; filter?: Filter[] }              // always distinct on origin_id
  | { kind: 'ratio'; numerator: MetricFormula; denominator: MetricFormula }   // null when denominator is 0
  | { kind: 'median_duration'; recordType: RecordType; startField: string; endField: string; filter?: Filter[] }
  | { kind: 'latest_snapshot'; recordType: RecordType; field: string }
  | { kind: 'count_due_within'; recordType: RecordType; dateField: string; days: number };
export function loadRegistry(): Map<string, MetricDefinition[]>;     // all versions, sorted
export function activeDefinition(id: string, at: string): MetricDefinition; // by effective_from/effective_to
export function assertDisplayable(id: string): void;                  // throws METRIC_NOT_REGISTERED
```
Seed metrics (v1, plain definitions written by you, ≤ 2 sentences, copy-lint clean): `revenue_collected`, `pipeline_value_open`, `lead_count`, `first_response_time_median`, `lead_to_close_rate`, `renewals_due_90d`, `renewals_due_180d`, `stale_listing_count`, `days_to_fill_median`, `deal_stage_time_median`, `retainer_revenue`, `campaign_spend_total`, `brand_deal_revenue`, `unpaid_invoice_count`, `call_to_enrolment_rate`, `program_renewal_rate`, `subscription_revenue`, `subscriber_churn_rate`, `promo_spend_total`. Each declares `segments`, `unit`, `owner_role`, `thresholds` (defaults ASSUMED), `refresh_cadence_s` (default 3600), `max_age_s` (default 2 × cadence), `completeness_rule.min` 0.95 (ASSUMED).

## Steps
1. Write the JSON Schema (all fields from `DATA-MODEL.md` §4.8 required; `unit` and `owner_role` required; `plain_definition` max 2 sentences; `name` max 60 chars).
2. Write seed definitions; run copy lint over names and definitions.
3. `metrics:check`: schema validation; copy lint; every published file's SHA-256 matches the lock; versions contiguous; at most one version with `effective_to = null` per id; previous version's `effective_to` equals the next version's `effective_from`.
4. `pnpm metrics:publish <id>@<version>` adds a file to the lock (manual, reviewed).
5. Mirror job writes `metric_def` rows (id, version, dates, sha256) into each tenant DB; idempotent.
6. Docs generator.

## Acceptance criteria (automated tests; exact names)
- [ ] `packages/metrics/src/registry.test.ts` › `all seed definitions validate against the schema`
- [ ] `scripts/metrics-check.test.ts` › `editing a published definition fails the check`
- [ ] `scripts/metrics-check.test.ts` › `metric without unit or owner fails`
- [ ] `scripts/metrics-check.test.ts` › `overlapping effective periods fail`
- [ ] `packages/metrics/src/registry.test.ts` › `activeDefinition picks the version effective at the given time`
- [ ] `packages/metrics/src/registry.test.ts` › `assertDisplayable throws for unregistered metrics`
- [ ] `packages/metrics/src/mirror.test.ts` › `mirror is idempotent and never rewrites an existing version row`
- [ ] `packages/metrics/src/docs.test.ts` › `generated docs list every metric with its plain definition`

## Security and privacy notes
- Definitions describe business metrics only. No metric may be defined on a prohibited or person-level field; the schema check rejects formulas referencing `counterparty_ref`.

## Definition of done
Global definition, plus: all seed definitions published in the lock.

## Report to return
`PREAMBLE.md` §9, plus: table of seed metrics (id, unit, segments, default thresholds) for the Chairman to review.
