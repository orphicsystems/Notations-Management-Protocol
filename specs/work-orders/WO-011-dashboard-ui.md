# WO-011: Client portal shell and dashboard (money number, freshness, completeness)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-011 | v1, launch-critical | M1 | WO-004, WO-010 | one session |

## Goal
The client portal shows one daily view: the money number against target with its freshness and completeness beside it, up to five supporting metrics with plain definitions, and honest failure states. Owners configure which metric is the money number.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.2, §12.2; `DATA-MODEL.md` §4.9 (`MetricEnvelope`, `dashboard_config`, `metric_target`); `PREAMBLE.md` §6.
- Display rules come from WO-010's envelope contract. The UI must not reinterpret them.

## Scope
**In:** `apps/web` layout, navigation, auth guard, tenant switcher (calls `POST /api/session/tenant`), Dashboard page, Metric detail page (series with version-break markers), Dashboard settings page (money metric, target, currency, supporting metrics ≤ 5, expected connectors), Data location page link, brand theming from brand config; API routes for dashboard config and targets; security headers (CSP, frame-ancestors none, referrer policy); copy catalog entries; placeholder panel "Decision queue" (filled by WO-018).
**Out:** staff console (WO-021); reports (WO-014); Market Brief view (WO-022).

## Files and modules to create
- `apps/web/src/{App.tsx,routes.tsx,api.ts}`, `apps/web/src/pages/{Dashboard,MetricDetail,DashboardSettings}.tsx`
- `packages/ui/src/components/{MoneyNumber,FreshnessBadge,CompletenessMeter,MetricCard,MetricDefinition,SeriesChart,StatusReason}.tsx`
- `packages/ui/src/copy/en.ts` (all strings; statuses explained in plain English)
- `workers/api/src/routes/dashboardConfig.ts` (`GET/PUT /api/dashboard/config`, `POST /api/dashboard/targets`)
- `workers/api/src/middleware/securityHeaders.ts`
- `apps/web/test/*.test.tsx` (Vitest + Testing Library)

## Interfaces and types
```ts
export interface MoneyNumberProps { envelope: DashboardResponse['money']; locale: string; timezone: string }
export interface DashboardConfigInput { money_metric_id: string; supporting_metric_ids: string[]; currency: string; expected_connector_ids: string[] } // supporting ≤ 5; all ids registered
```
Rendering contract:
| quality_status | Value | Badge | Text |
|---|---|---|---|
| OK | shown | "Up to date" with as-of time | completeness shown as a percentage |
| STALE | shown greyed | "Out of date" | "As of <time>. <reason>" |
| INCOMPLETE, SOURCE_CONFLICT, NO_DATA, SCHEMA_FAIL | **not shown** (dash) | status label | reason plus "Last good: <value> on <date>" when `last_good` exists |
Evidence tag shown as a small label (Observed, Verified, Inferred, Unverified). Version break: vertical marker with "Definition changed" and a link to both definitions.

## Steps
1. Layout, routing, auth guard (redirect to login), CSRF header on mutations.
2. Components with stories-as-tests (render each status).
3. Dashboard and metric detail pages.
4. Settings page (client_owner, operator assigned, founder); validation server-side too; audit `dashboard.configured`.
5. Security headers on all `workers/api` responses: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.

## Acceptance criteria (automated tests; exact names)
- [ ] `apps/web/test/MoneyNumber.test.tsx` › `renders exactly one money number`
- [ ] `apps/web/test/MoneyNumber.test.tsx` › `stale source shows greyed value with as-of time`
- [ ] `apps/web/test/MoneyNumber.test.tsx` › `incomplete, conflict, no-data and schema-fail never render a number`
- [ ] `apps/web/test/MoneyNumber.test.tsx` › `missing source lowers the completeness shown`
- [ ] `apps/web/test/MetricCard.test.tsx` › `every metric shows its plain definition`
- [ ] `apps/web/test/SeriesChart.test.tsx` › `version break is marked`
- [ ] `workers/api/test/dashboardConfig.test.ts` › `more than 5 supporting metrics is rejected`
- [ ] `workers/api/test/dashboardConfig.test.ts` › `unregistered metric id is rejected`
- [ ] `workers/api/test/dashboardConfig.test.ts` › `viewer cannot change dashboard config`
- [ ] `workers/api/test/securityHeaders.test.ts` › `responses carry strict CSP and no-referrer`
- [ ] `tests/copy/ui.test.ts` › `all portal copy passes copy lint`

## Security and privacy notes
- No third-party scripts, fonts or analytics. All assets self-hosted.
- No client data in URLs (IDs only).

## Definition of done
Global definition, plus: screenshots (from the local dev server with synthetic data) of each status state attached to the pull request.

## Report to return
`PREAMBLE.md` §9, plus: list of copy keys added; screenshot file names.
