# WO-023: Aggregate opt-in export to Notation Systems (v2)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-023 | **v2, not launch-critical. Do not start until the Chairman approves Q-15 and counsel signs off the consent wording.** | post-M3 | WO-009, WO-012, WO-015, WO-020 | one session |

## Goal
Let clients opt in, separately and for one purpose, to contributing de-identified aggregate business metrics to Notation Systems. Aggregates are computed inside each tenant, suppressed below minimum counts, pooled only across consenting tenants, approved by the Founder per release, and never carry tenant, row or pseudonymous IDs.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.8; `DATA-MODEL.md` §4.16, §4.24; `PREAMBLE.md` §5.6.
- Legal context: computing aggregates across clients may make Hushline a controller for that activity; the DPA outline's mitigations (in-tenant computation, minimum counts, separate opt-in, de-identified outputs only) are the design.

## Scope
**In:** consent purpose `notation_aggregate_export` (separate request, wording version and hash; withdrawal effective next run); in-tenant aggregation job producing cells (niche, metric, period, value, record_count) only from `metric_value` rows with `pooling_allowed=1` and status OK; pooling job combining cells across consenting tenants into `aggregate_cell` (aggregates D1) with suppression (record_count < 10 or tenant_count < 3, both ASSUMED and configurable); `aggregate_export` approval subject; release manifest to a separate R2 bucket for Notation Systems; console page; audit.
**Out:** differential privacy (later); any row-level or pseudonymous data; creator-brand tenants (refused).

## Files and modules to create
- `packages/lifecycle/src/aggregates/{consent,inTenant,pool,suppress,release,subject}.ts`
- `infra/migrations/agg/0001_init.sql`, `infra/migrations/tenant/00NN_pooling_flag.sql` (if needed)
- `workers/jobs/src/handlers/{aggregateInTenant.ts,aggregatePool.ts}`
- `workers/console/src/routes/aggregates.ts`, `apps/console/src/pages/Aggregates.tsx`, `apps/web/src/pages/Consents.tsx` (add the purpose)
- `tests/aggregates/*.test.ts`

## Interfaces and types
```ts
export interface AggregateCellOut { niche_id: string; metric_id: string; metric_version: number; period: string; value: number | null; record_count: number; tenant_count: number; suppressed: boolean } // no other fields allowed (Zod .strict())
export const SUPPRESSION = { minRecordsPerCell: 10, minTenantsPerPooledCell: 3 } as const; // ASSUMED, config
```

## Steps
1. Consent purpose and portal flow (client_owner only); API refuses the purpose for creator-brand tenants.
2. In-tenant job; pooling job; suppression.
3. Release subject, Founder approval, manifest.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/aggregates/suppress.test.ts` › `a cell with k-1 records is suppressed and with k is released`
- [ ] `tests/aggregates/suppress.test.ts` › `pooled cell with fewer than 3 tenants is suppressed`
- [ ] `tests/aggregates/consent.test.ts` › `tenants without consent or after withdrawal contribute nothing`
- [ ] `tests/aggregates/consent.test.ts` › `API refuses pooling consent for a creator tenant`
- [ ] `tests/aggregates/shape.test.ts` › `output cells contain no tenant, row or pseudonymous ids`
- [ ] `tests/aggregates/release.test.ts` › `release requires founder approval`
- [ ] `tests/aggregates/source.test.ts` › `only metric values with pooling_allowed and status OK are used`

## Security and privacy notes
- No query path joins two tenant databases; pooling reads only in-tenant output cells.

## Definition of done
Global definition, plus: a design note in `docs/aggregates.md` for counsel describing exactly what leaves each tenant.

## Report to return
`PREAMBLE.md` §9, plus: a synthetic sample release manifest.
