# WO-021: Operator and Founder console

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-021 | v1, launch-critical | M2 | WO-005, WO-012, WO-015, WO-018, WO-020 | two sessions: (a) steps 1-4, (b) steps 5-8 |

## Goal
One staff console where the Founder stays in the loop on every account: tenant overview, approvals, notifications, audit and incidents, rights requests, break-glass, tenant lifecycle, Founder-access requests from Partner clients, and system health. Every screen uses the server-side staff session tenant; no tenant ID ever comes from a URL.

## Context and dependencies
- Read: `ARCHITECTURE.md` §5.3, §11, §12; `DATA-MODEL.md` §4.12, §4.14, §4.19, §4.23; `PREAMBLE.md` §4-§5.

## Scope
**In:** `apps/console` pages and `workers/console` routes for:
1. **Tenants overview:** status, tier, residency, PIA status, money-number quality status, completeness, open approvals, DLQ items, usage %, hours %, last sync. Opaque keys plus console-only display names.
2. **Tenant workspace:** select tenant (`POST /staff/session/tenant`, audited), then dashboard (staff view of envelopes), decision queue, connectors and sync runs (quarantine counts, never values), reports, presence audits, drafts.
3. **Approvals inbox** (polish of WO-012): filters by kind; content view; lint findings; approve or reject with step-up; release and mark sent manually.
4. **Notifications centre:** grade-5 items, usage 80/100, hours 80, DLQ, quality fails, incidents, approvals pending, Founder-access requests; mark read.
5. **Audit viewer** (filters, pagination, chain verification button) and **incident register** (open, assess real risk of serious injury, record notification dates, close).
6. **Rights requests:** create, identity check, due date (received + 30 days), route (client as controller or us), closure note; overdue highlighted.
7. **Break-glass:** admin requests (reason), Founder approves (step-up), 1-hour window, banner during the session, auto-expiry, audited, Founder notified.
8. **Tenant lifecycle and settings:** create provisioning request (admin runs the script), status transitions (`review` → `onboarding` → `active` → `offboarding`), set tier (founder, step-up), PIA status (founder), operator assignments (founder), feature flags (read-only, except `model_mode` which stays `off` and is shown as locked), DLQ list with retry; **system health** page (crons, queue depth, migrations per tenant, audit verification result).
Plus the portal side of **Founder access** for Partner tenants: "Ask the Founder" form in `apps/web` creating an in-app request (not a message to any outside channel), gated by capability `founder_access`.
**Out:** any outbound channel; editing client data on the client's behalf beyond the actions already defined; creative direction workspace (v2).

## Files and modules to create
- `apps/console/src/pages/{Tenants,TenantWorkspace,Approvals,Notifications,Audit,Incidents,RightsRequests,BreakGlass,TenantSettings,SystemHealth,Dlq}.tsx`
- `workers/console/src/routes/{tenants.ts,notifications.ts,rights.ts,breakglass.ts,settings.ts,health.ts,dlq.ts,founderAccess.ts}`
- `apps/web/src/pages/AskFounder.tsx`, `workers/api/src/routes/founderAccess.ts`
- `infra/migrations/control/0006_console.sql` (rights_request, founder_access_request, any missing indexes)
- `tests/console/*.test.ts`

## Interfaces and types
```ts
export interface TenantOverviewRow { tenant_key: string; display_name: string; status: TenantStatus; tier: Tier | null; residency: Residency; pia_status: PiaStatus; money_status: QualityStatus; completeness: number | null; open_approvals: number; dlq: number; usage_pct: number; hours_pct: number | null; last_sync_at: string | null }
export interface FounderAccessRequest { id: string; tenant_id: Id<'ten'>; created_by: Id<'usr'>; topic: string; body: string; status: 'open' | 'answered' | 'closed'; created_at: string } // body copy-lint not required; never leaves the platform
```
Operators see only assigned tenants in every list. Founder and admin see all; admin cannot open tenant data without an active break-glass window.

## Steps
1. Tenants overview API (control-plane data plus per-tenant summaries fetched through `tenant-db` one tenant at a time; no cross-tenant joins).
2. Tenant selection and workspace pages.
3. Approvals inbox polish and notifications centre.
4. Audit viewer and incident register.
5. Rights requests.
6. Break-glass.
7. Lifecycle and settings, system health, DLQ.
8. Founder access (portal and console).

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/console/tenants.test.ts` › `unassigned operator never sees a tenant in any list and gets 404 on selection`
- [ ] `tests/console/tenants.test.ts` › `console routes ignore tenant ids in path, query and body`
- [ ] `tests/console/tenants.test.ts` › `tenant selection is audited`
- [ ] `tests/console/breakglass.test.ts` › `admin cannot read tenant data without an approved break-glass window`
- [ ] `tests/console/breakglass.test.ts` › `break-glass expires after 1 hour and notifies the founder`
- [ ] `tests/console/rights.test.ts` › `rights request gets a due date 30 days out and overdue requests are flagged`
- [ ] `tests/console/incidents.test.ts` › `incident cannot close without a serious-injury assessment`
- [ ] `tests/console/settings.test.ts` › `tier change requires founder and step-up`
- [ ] `tests/console/settings.test.ts` › `model_mode cannot be changed from the console`
- [ ] `tests/console/founderAccess.test.ts` › `only partner tenants can submit a founder access request and it creates a notification, not a message`
- [ ] `tests/console/quarantine.test.ts` › `sync run views show quarantine counts and never rejected values`
- [ ] `tests/copy/console-client.test.ts` › `client-facing strings added here pass copy lint`

## Security and privacy notes
- Console is behind Cloudflare Access and the staff session; every route uses `requireRoles`.
- Display names appear only in console responses, never in logs.

## Definition of done
Global definition, plus: a short `docs/console-guide.md` for the Founder: daily routine (notifications, approvals, quality fails, incidents).

## Report to return
`PREAMBLE.md` §9, plus: page list with roles allowed per page.
