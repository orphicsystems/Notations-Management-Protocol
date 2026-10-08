# WO-010: Quality gate and metric envelope

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-010 | v1, launch-critical | M1 | WO-009 | one session |

## Goal
Replace the minimal gate with the full set of checks (freshness, completeness, schema, drift, reconciliation), apply the fixed precedence, set evidence tags, and serve every metric only as a `MetricEnvelope`. A failed sync can never produce a money number that looks current.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.2; `DATA-MODEL.md` §1.6, §1.7, §2 (`QUALITY_PRECEDENCE`), §4.9.

## Scope
**In:** `packages/quality` checks and envelope builder; `GET /api/metrics/:metricId` and `GET /api/dashboard` (money number plus up to 5 supporting metrics) returning envelopes; daily quality summary cron; staff notification on `fail`; ADR-0013.
**Out:** UI rendering (WO-011); decision admission (WO-018).

## Files and modules to create
- `packages/quality/src/checks/{freshness,completeness,schema,drift,reconciliation}.ts`, `precedence.ts`, `evidence.ts`, `envelope.ts`, `gate.ts`, `index.ts`
- `workers/api/src/routes/metrics.ts`, `workers/api/src/routes/dashboard.ts`
- `workers/jobs/src/cron/dailyQuality.ts`
- `tests/quality/*.test.ts`
- `docs/adr/0013-metric-envelope.md`, `docs/quality-gate.md`

## Interfaces and types
```ts
export interface CheckResult { key: 'freshness' | 'completeness' | 'schema' | 'drift_rowcount' | 'drift_nullfrac' | 'drift_sum' | 'reconciliation'; status: 'pass' | 'warn' | 'fail'; implies?: QualityStatus; observed: Record<string, number | string>; threshold: Record<string, number | string> }
export function worstStatus(statuses: QualityStatus[]): QualityStatus; // QUALITY_PRECEDENCE
export function buildEnvelope(row: MetricValueRow, def: MetricDefinition, checks: CheckResult[], sources: EnvelopeSource[], lastGood: MetricValueRow | null): MetricEnvelope;
export interface DashboardResponse { money: MetricEnvelope & { target: { value: number | null; period: string } | null }; supporting: MetricEnvelope[]; generated_at: string } // supporting.length <= 5
```
Check rules:
- **Freshness:** STALE when `now − last_sync_at > def.max_age_s` for any expected source.
- **Completeness:** INCOMPLETE when `completeness < def.completeness_rule.min`.
- **Schema:** SCHEMA_FAIL when any contributing batch quarantined rows on a required field of a record type the metric uses (tolerance 0, ASSUMED); counts reported.
- **Drift:** row count, null fraction and sum versus trailing baseline (8 periods); `warn` beyond 3× the baseline's median absolute deviation (ASSUMED); drift alone never withholds.
- **Reconciliation:** when `def.reconcile_with` is set and two connectors from **different origin groups** report the quantity, relative gap > `def.tolerance` → SOURCE_CONFLICT; within tolerance → evidence `VERIFIED`. A source with `derived_from` or the same `originGroup` never corroborates.
- **Evidence:** default `OBSERVED`; `VERIFIED` per above or when the only source is the designated source of record and all checks pass; `INFERRED` when completeness uses baseline expectations; `UNVERIFIED` when a check could not run.
- **Display contract (enforced by the envelope):** STALE keeps `value` and sets `reason='stale'` with `as_of`; any other non-OK status sets `value=null`, `reason`, and `last_good`. No zero-fill, no interpolation, no cache fallback.

## Steps
1. Implement each check as a pure function with fixtures.
2. Gate composes checks, applies precedence, writes `quality_check` rows and the `metric_value` status.
3. Envelope builder and API routes (`dashboard.read` permission). `assertDisplayable` on every metric served.
4. Daily summary cron: counts per status per tenant; staff notification for any `fail`.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/quality/freshness.test.ts` › `source past max_age gives STALE with value kept and as_of shown`
- [ ] `tests/quality/completeness.test.ts` › `5 of 7 days gives value null with reason and last good date`
- [ ] `tests/quality/schema.test.ts` › `missing required field quarantines records and gives SCHEMA_FAIL`
- [ ] `tests/quality/nodata.test.ts` › `empty response gives NO_DATA, never 0`
- [ ] `tests/quality/precedence.test.ts` › `worst status wins: SCHEMA_FAIL > NO_DATA > INCOMPLETE > SOURCE_CONFLICT > STALE`
- [ ] `tests/quality/reconciliation.test.ts` › `gap beyond tolerance between independent origins gives SOURCE_CONFLICT`
- [ ] `tests/quality/reconciliation.test.ts` › `derived_from source adds no corroboration`
- [ ] `tests/quality/reconciliation.test.ts` › `agreement with source of record marks evidence VERIFIED`
- [ ] `tests/quality/envelope.test.ts` › `API never returns a bare number for a metric`
- [ ] `tests/quality/envelope.test.ts` › `dashboard returns exactly one money number and at most 5 supporting metrics`
- [ ] `tests/quality/envelope.test.ts` › `unregistered metric cannot be served`
- [ ] `tests/quality/drift.test.ts` › `drift beyond threshold warns but does not withhold`

## Security and privacy notes
- Envelope `sources` show connector labels and timestamps only; no record content.

## Definition of done
Global definition, plus: `docs/quality-gate.md` explains each status in plain English for the Chairman.

## Report to return
`PREAMBLE.md` §9, plus: the fixture matrix (inputs → status) used in tests.
