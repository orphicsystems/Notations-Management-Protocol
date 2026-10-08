# WO-029: MCP metering, rate limits, entitlements and brief licences

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-029 | MCP phase | M4a | WO-025, WO-027, WO-020 | one session |

## Goal
Every MCP call is checked against capabilities, licences, flags and grant status at call time, metered idempotently in credits, and rate-limited. The credit ceiling behaves per Counsel ruling 7: the call in progress finishes, later calls get a clear ceiling error, the Founder is alerted, and nothing is auto-purchased.

## Context and dependencies
- Read: `MCP.md` §2, §9; `DATA-MODEL.md` §4.3, §4.15, §4.25 (`brief_licence`); WO-020 (entitlements, ceiling, lint against tier-name branches); WO-022 (niches, releases).
- Product manager: the most likely mistake is baking entitlements into the credential at issue time, so downgrades and revocations silently fail.

## Scope
**In:**
- Entitlement check `requireMcpEntitlement(ctx, product)`, run on every call:
  - capability `mcp_brief` / `mcp_client` from `tier_policy`;
  - for Brief, an active `brief_licence` for the niche;
  - for Client, `mcp_client_global` plus the tenant's `mcp_client_enabled`.
- `brief_licence` table, plus console management (Founder grants and ends; a licence can only be granted where the niche has a released brief).
- Licence auto-end on downgrade below the capability, niche withdrawal, suspension or offboarding.
- Meters `mcp_calls` and `brief_mcp_calls` with weights from `credit-rates.json` (ASSUMED: read 1, series 2, brief 3, draft 10, times the scale). Drafts stay on `agent_actions`. Idempotency key `grant_id:request_id`.
- Limit rules for MCP keys (per grant per minute and per day, per tenant per day, drafts per tenant per hour) in `limits.json`.
- Ceiling behaviour, Founder notification and usage shown per grant.

**Out:** standalone (non-tenant) licences (Q-46); overage purchase; any price.

## Files and modules to create
- `packages/usage/src/mcp.ts`, `packages/usage/src/brief-licence.ts`
- `packages/schema/credit-rates.json` (edit), `packages/schema/limits.json` (edit)
- `infra/migrations/control/00NN_brief_licence.sql`
- `workers/console/src/routes/brief-licences.ts`, `apps/console/src/pages/BriefLicences.tsx`
- `tests/mcp/{entitlements.test.ts,metering.test.ts,ceiling.test.ts,limits.test.ts}`

## Interfaces and types
```ts
export interface BriefLicence {
  id: Id<'bli'>; tenant_id: Id<'ten'>; niche_id: string; terms_version: string;
  starts_at: string; ends_at: string; status: 'active' | 'ended' | 'revoked';
  granted_by: Id<'usr'>; ended_reason: null | 'term_end' | 'downgrade' | 'niche_withdrawn' | 'suspended' | 'offboarding' | 'founder';
}
export function requireMcpEntitlement(ctx: TenantContext | BriefContext, product: 'brief' | 'client', nicheId?: string): Promise<{ ok: true } | { ok: false; code: 'UNKNOWN_ID' | 'FORBIDDEN_ROLE' }>;
export function meterMcpCall(ctx: TenantContext | BriefContext, ev: { grantId: Id<'mgr'>; requestId: string; tool: string; toolVersion: number; weightKey: 'read' | 'series' | 'brief' | 'draft' }): Promise<{ credits: number; ceilingReachedNow: boolean }>;
export function ceilingState(tenantId: Id<'ten'>): Promise<'open' | 'reached' | 'lifted'>;
```
Ceiling rule:
1. Before the handler, if the state is `reached`, return `CEILING_REACHED` (outcome `ceiling`, metered zero).
2. If not, run the call and meter it. If that call crosses 100%, return its result with `_meta["hushline/usage"].ceiling_reached = true` and raise one `usage_100` notification for the tenant and period.
3. The Founder's lift (WO-020) reopens.

## Steps
1. Build the licence table, the console pages and the auto-end hooks.
2. Implement the entitlement check, called from both adapters after token verification and before `invokeTool` / `invokeBriefTool`.
3. Add weights and the metering call with idempotency.
4. Implement ceiling behaviour exactly as above, and add the MCP limit rules.
5. Show MCP usage per grant on the portal Connected assistants page and in the console.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/entitlements.test.ts` › `operator tenant lists the client tool set and no brief tools`
- [ ] `tests/mcp/entitlements.test.ts` › `core tenant gets no mcp tools`
- [ ] `tests/mcp/entitlements.test.ts` › `downgrade below mcp_brief blocks brief tools on the next call`
- [ ] `tests/mcp/entitlements.test.ts` › `revoked or ended licence returns UNKNOWN_ID for that niche on the next call`
- [ ] `tests/mcp/entitlements.test.ts` › `licence cannot be granted for a niche without a released brief`
- [ ] `tests/mcp/entitlements.test.ts` › `client tools return 404 while mcp_client_enabled is off for the tenant`
- [ ] `tests/mcp/metering.test.ts` › `credits per call equal weight times scale for the active rate version`
- [ ] `tests/mcp/metering.test.ts` › `replayed request id meters once`
- [ ] `tests/mcp/metering.test.ts` › `rejected calls meter zero`
- [ ] `tests/mcp/ceiling.test.ts` › `the call that reaches the ceiling finishes and is flagged ceiling_reached`
- [ ] `tests/mcp/ceiling.test.ts` › `later calls return CEILING_REACHED with a plain message`
- [ ] `tests/mcp/ceiling.test.ts` › `one founder notification per tenant and period; nothing is purchased`
- [ ] `tests/mcp/ceiling.test.ts` › `founder lift resumes calls`
- [ ] `tests/mcp/limits.test.ts` › `call 61 in a minute returns 429 with retry-after`
- [ ] `tests/mcp/limits.test.ts` › `draft creation over the hourly cap returns RATE_LIMITED`

## Security and privacy notes
- Usage events hold counts, the tool name and versions only, never arguments.
- Licence checks live in code paths, never in token claims. Tokens are opaque and carry nothing.

## Definition of done
Global definition, plus: `docs/assumptions.md` lists weights, scale and limits; the console shows licences and MCP usage.

## Report to return
`PREAMBLE.md` §9, plus: weights and limits used; ceiling test trace (calls before, at and after 100%).
