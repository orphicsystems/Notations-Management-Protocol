# WO-009: Metrics computation and money number

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-009 | v1, launch-critical | M1 | WO-007, WO-008 | one session |

## Goal
Compute metric values per tenant from current source records using the registry formulas, deduplicated by origin, in the tenant's timezone, append-only, each tied to `metric_id@version` and an input hash. Compute coverage figures for completeness. Never zero-fill.

## Context and dependencies
- Read: `DATA-MODEL.md` §1.6-§1.8, §4.8, §4.9; `ARCHITECTURE.md` §6.2.
- WO-010 adds the full quality gate. This work order must already return `NO_DATA` for empty inputs and compute coverage; it sets `quality_status` through the `QualityGate` interface with a minimal implementation (NO_DATA, INCOMPLETE, else OK) that WO-010 replaces.

## Scope
**In:** formula evaluator over tenant D1; period windows (day, week, month) in tenant timezone; dedupe by `origin_id` preferring the source-of-record connector; single-currency rule (other currencies excluded and counted against record coverage); coverage computation; `metric_value` writes with `input_hash` (no new row when unchanged); as-of reader; `metrics_compute` job handler and hourly cron trigger; `metric_target` and `dashboard_config` tables; usage meter `metric_recomputes`.
**Out:** freshness, schema, drift and reconciliation checks (WO-010); UI (WO-011).

## Files and modules to create
- `packages/metrics/src/compute.ts`, `windows.ts`, `dedupe.ts`, `coverage.ts`, `asOf.ts`, `gate.ts` (interface plus minimal impl)
- `workers/jobs/src/handlers/metricsCompute.ts`, `workers/jobs/src/cron/hourly.ts`
- `infra/migrations/tenant/0004_metric_values.sql` (metric_value with append-only triggers, quality_check, metric_target, dashboard_config)
- `tests/metrics/*.test.ts`

## Interfaces and types
```ts
export interface Period { grain: 'day' | 'week' | 'month'; validFrom: string; validTo: string } // tenant-tz boundaries as UTC
export interface ComputeInput { def: MetricDefinition; period: Period; records: SourceRecordRow[]; dashboardCurrency: string; expected: { sources: string[]; recordsByConnector: Record<string, { expected: number | null; source: 'provider' | 'declared' | 'baseline' }> } }
export interface ComputeResult { value: number | null; valueMinor: number | null; inputHash: string; sourcesReporting: string[]; sourceCoverage: number; recordCoverage: number; completeness: number; excludedOtherCurrency: number; coverageEvidence: EvidenceTag }
export function compute(input: ComputeInput): ComputeResult;
export interface QualityGate { evaluate(ctx: TenantContext, r: ComputeResult, def: MetricDefinition, period: Period): Promise<{ status: QualityStatus; checks: QualityCheckRow[]; evidence: EvidenceTag; reason: string | null }> }
export function readAsOf(ctx: TenantContext, metricId: string, validAt: string, knownAt?: string): Promise<MetricValueRow | null>;
```
Rules:
- `count` is distinct on `origin_id`; `sum` takes one record per `origin_id` (the source-of-record connector's version if present, else the earliest-retrieved).
- `value = null` when there are no contributing records (`NO_DATA`), when a ratio's denominator is 0, or when the gate withholds. Never `0` by default, never `?? 0`.
- `completeness = min(sourceCoverage, recordCoverage)`; when expected records come from a baseline, `coverageEvidence = 'INFERRED'`.
- Baseline expected records: median of the last 8 equal periods (ASSUMED).

## Steps
1. Windows in tenant timezone (use `Intl` APIs; test daylight-saving transitions).
2. Dedupe and currency rules.
3. Evaluator for each formula kind.
4. Coverage: sources expected from `dashboard_config.expected_connector_ids_json`; sources reporting = those with a successful `sync_run` covering the period; records per connector per `DATA-MODEL.md` §1.7.
5. Write `metric_value` only when `(metric_id, metric_version, valid_from, input_hash)` is new; corrections insert a new row with later `recorded_at`.
6. Job handler and hourly cron; meter `metric_recomputes`.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/metrics/compute.test.ts` › `same sale arriving from CRM and payments is counted once`
- [ ] `tests/metrics/compute.test.ts` › `empty input yields NO_DATA with null value, never 0`
- [ ] `tests/metrics/compute.test.ts` › `ratio with zero denominator is null`
- [ ] `tests/metrics/compute.test.ts` › `other-currency records are excluded and lower record coverage`
- [ ] `tests/metrics/coverage.test.ts` › `completeness is the lower of source coverage and record coverage`
- [ ] `tests/metrics/coverage.test.ts` › `5 of 7 expected days gives record coverage 0.714 and INCOMPLETE`
- [ ] `tests/metrics/coverage.test.ts` › `baseline-derived expectation marks completeness INFERRED`
- [ ] `tests/metrics/windows.test.ts` › `day boundaries follow the tenant timezone across DST changes`
- [ ] `tests/metrics/history.test.ts` › `value inserted t1 and corrected t2: as-of t1 returns the old value and both rows exist`
- [ ] `tests/metrics/history.test.ts` › `metric_value rejects UPDATE and DELETE`
- [ ] `tests/metrics/history.test.ts` › `every metric value references metric_id and version`
- [ ] `tests/metrics/history.test.ts` › `a new definition version never rewrites values computed with the old version`
- [ ] `tests/metrics/idempotency.test.ts` › `recompute with unchanged inputs writes no new row`

## Security and privacy notes
- Computation reads only the session/job tenant's store. Metric values hold business figures only.

## Definition of done
Global definition.

## Report to return
`PREAMBLE.md` §9, plus: a worked example (synthetic) showing records in, value and coverage out for `revenue_collected`.
