# WO-020: Usage metering, credits and tier entitlements

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-020 | v1, launch-critical | M2 | WO-007, WO-012 | one session |

## Goal
Meter usage server-side at each cost point with idempotency, convert units to credits with versioned rates, track monthly allowances per tier (Core 90, Operator 250, Command 750, Partner 1,250), alert at 80% and 100%, pause optional jobs at the ceiling until the Founder lifts it, record overage credits with the configured multiplier, and drive every capability from `tier_policy` config. No money anywhere.

## Context and dependencies
- Read: `DATA-MODEL.md` §4.3, §4.15; `ARCHITECTURE.md` §8; `PREAMBLE.md` §1.
- Earlier work orders call `UsageSink.meter()`; this work order makes it real.

## Scope
**In:** `packages/usage` (meter sink, credit conversion, period rollups in tenant timezone, alerts, ceiling, overage, entitlement checks, delivery hours log and 80% cap alert); `tier_policy` seeding from `packages/schema/tiers.json`; `credit_rate` seeding from `packages/schema/credit-rates.json` (all ASSUMED); `requireCapability()` middleware; usage API for clients and staff; usage export (credits only) for billing; Founder "lift ceiling" action; first-30-day subsidy rule (usage in the paid review and first 30 days counted but capped at 1× the monthly allowance before overage, ASSUMED); ADR-0017.
**Out:** prices, invoices, payment processing (outside the platform; Q-1).

## Files and modules to create
- `packages/usage/src/{sink.ts,rates.ts,periods.ts,alerts.ts,ceiling.ts,overage.ts,entitlements.ts,hours.ts,export.ts,index.ts}`
- `packages/schema/tiers.json`, `packages/schema/credit-rates.json`
- `infra/migrations/control/0005_usage.sql`
- `workers/api/src/routes/usage.ts` (`GET /api/usage`), `workers/console/src/routes/usage.ts` (`GET /staff/usage`, `POST /staff/usage/:tenant/lift-ceiling` with step-up, `POST /staff/hours`, `GET /staff/usage/export?period=`)
- `workers/jobs/src/cron/usageRollup.ts`
- `tests/usage/*.test.ts`
- `docs/adr/0017-credits-and-tier-policy.md`, `docs/usage.md`

## Interfaces and types
```ts
export interface TierPolicy { tier: Tier; version: number; allowance_credits: number; overage_multiplier: number; capabilities: Record<Capability, boolean>; alert_thresholds: number[]; pause_optional_jobs_at: number; effective_from: string }
export type Capability = 'dashboard' | 'decision_queue' | 'csv_connector' | 'oauth_connectors' | 'managed_operations' | 'digest_and_letter_drafts' | 'market_brief' | 'presence_audit' | 'creative_direction_workspace' | 'founder_access' | 'data_export';
export function hasCapability(env: Env, tenantId: Id<'ten'>, cap: Capability): Promise<boolean>; // reads tier_policy at request time (no deploy needed to change)
export function requireCapability(cap: Capability): MiddlewareHandler;
export interface UsageSummary { period: string; allowance_credits: number; used_credits: number; overage_credits: number; overage_multiplier: number; by_meter: Record<Meter, { qty: number; credits: number }>; paused_optional: boolean }
export function isOptionalJob(kind: string): boolean; // agent tool drafts, optional syncs beyond the daily required one, presence audits, report renders
```
Rules:
- Meters are written only by server code at the cost point, keyed by the context tenant, with idempotency keys; a replayed key does not double-count; no client route can write meters.
- Exactly one alert per threshold per period (80%, 100%) to staff and an in-app client banner; at 100% a Founder queue notification; never an automatic purchase.
- At `pause_optional_jobs_at`: optional jobs are deferred (status `paused_ceiling`) until the Founder lifts the ceiling; required syncs and dashboard reads continue.
- Overage credits = used − allowance (after the subsidy rule); export shows credits and the multiplier only.
- `market_brief` capability is effective only when the tenant's niche has a released brief.
- Delivery hours: staff log minutes per tenant; at 80% of the tenant's cap (ASSUMED placeholder) notify staff (`hours_80`).

## Steps
1. Seed tier policy and credit rates; tests that changing a `tier_policy` row changes behaviour without a deploy.
2. Real `UsageSink`; idempotency; rollups per period in tenant timezone.
3. Alerts, ceiling, Founder lift action (step-up, audited).
4. `requireCapability()` applied to: presence audit, digest and letter jobs, Market Brief routes, Founder access request; replace any earlier ad-hoc checks.
5. Usage pages (client summary; staff all tenants) and export.
6. Delivery hours log.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/usage/policy.test.ts` › `changing a tier_policy flag changes behaviour without a code deploy`
- [ ] `tests/usage/policy.test.ts` › `allowances are 90, 250, 750 and 1250 credits`
- [ ] `tests/usage/policy.test.ts` › `command tenant in a niche without a brief cannot enable market brief`
- [ ] `tests/usage/meter.test.ts` › `replayed idempotency key does not double-count`
- [ ] `tests/usage/meter.test.ts` › `no client route can write a usage event`
- [ ] `tests/usage/alerts.test.ts` › `tenant at 80 and 100 percent gets exactly one alert each and nothing is purchased`
- [ ] `tests/usage/ceiling.test.ts` › `ceiling pauses optional jobs until the founder lifts it`
- [ ] `tests/usage/ceiling.test.ts` › `required syncs continue at the ceiling`
- [ ] `tests/usage/overage.test.ts` › `overage credits respect the first-30-day subsidy cap`
- [ ] `tests/usage/export.test.ts` › `usage export contains no field values from client records and no currency amounts`
- [ ] `tests/usage/hours.test.ts` › `hours at 80 percent of cap notify staff once`
- [ ] `tests/usage/lint.test.ts` › `no feature code branches on tier names` (scan for `tier ===` / `tier ==` outside packages/usage)

## Security and privacy notes
- Usage events hold counts and IDs only. No record content.

## Definition of done
Global definition, plus: `docs/usage.md` lists every meter, its cost point, and its ASSUMED credit rate.

## Report to return
`PREAMBLE.md` §9, plus: table of meters with cost points and rates; list of optional job kinds.
