# WO-033: Client MCP enablement gates, outside-AI disclosure and opt-in

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-033 | MCP phase | M4b | WO-027, WO-029, WO-030, WO-032; M4a launched | one session |

## Goal
Build the per-tenant switch `mcp_client_enabled` (default off) and the four gates it requires: the Chairman's ruling, a privacy impact assessment covering Client MCP, the updated data-location and outside-AI disclosure, and the client's written opt-in as a consent record. Any gate lapsing switches the tenant off and revokes its grants. This is the code form of the only exception to the "no client data to outside AI services" rule.

## Context and dependencies
- Read: `MCP.md` §2.1, §2.2, §12; `PREAMBLE.md` §5.5; `ARCHITECTURE.md` §13; `DATA-MODEL.md` §4.2 (`pia_status`, `pia_scope`), §4.16 (consent), §4.23 (`feature_flag`); Q-3, Q-35, Q-38.
- The code can be built and merged with every flag off. **Production enablement for any tenant waits for the Chairman's ruling (Q-38) and the other gates.**

## Scope
**In:**
- `assertClientMcpGates(tenantId)`, which replaces the WO-027 stub.
- Console toggle for `mcp_client_enabled`: Founder only, step-up, refused with `GATE_NOT_MET` unless all gates pass, audited `mcp.flag.changed`.
- Gate-lapse watcher, run on consent withdrawal, wording bump, PIA change and ruling flag change. It sets the flag off, revokes all Client grants (reason `gate_lapsed`) and audits `mcp.gate.lapsed`.
- Consent purpose `client_ai_connection`: screen in the portal (client_owner, step-up), wording file `docs/consent/client-ai-connection.md` (placeholder text marked for counsel), versioned and hashed.
- `data_location_disclosure` wording version bump with the MCP and outside-AI section, and the minimum version for Client MCP in config.
- `pia_scope` value `client_mcp`.
- `client_mcp_ruling` read from deploy config only, never writable from any route.
- Portal: Client MCP appears in Connected assistants only when the tenant is enabled.
- ADR-0025.

**Out:** writing the legal text (counsel does), any tenant enablement in production, customer-personal-data scope (Q-40).

## Files and modules to create
- `packages/mcp-auth/src/gates.ts`, `packages/mcp-auth/src/gate-watch.ts`
- `workers/console/src/routes/mcp-client-flag.ts`, `apps/console/src/pages/McpClientEnablement.tsx`
- `apps/web/src/pages/ClientAiConnectionConsent.tsx`, `workers/api/src/routes/consent-client-ai.ts`
- `docs/consent/client-ai-connection.md` (placeholder, counsel to write), `docs/data-location.md` (edit: MCP section placeholder)
- `packages/schema/mcp/gates.json` (minimum disclosure version, PIA scope key)
- `tests/mcp/gates/{gates.test.ts,lapse.test.ts,consent.test.ts,flag.test.ts}`
- `docs/adr/0025-client-mcp-gates.md`

## Interfaces and types
```ts
export type ClientMcpGate = 'ruling' | 'pia' | 'disclosure' | 'opt_in';
export interface GateReport { tenantId: Id<'ten'>; passed: Record<ClientMcpGate, boolean>; evidence: { ruling_ref: string | null; pia_date: string | null; disclosure_version: string | null; opt_in_consent_id: Id<'cns'> | null } }
export function assertClientMcpGates(env: Env, tenantId: Id<'ten'>): Promise<GateReport & { ok: boolean }>;
export function onGateEvent(env: Env, ev: { tenantId: Id<'ten'>; kind: 'consent_withdrawn' | 'wording_bumped' | 'pia_changed' | 'ruling_cleared' }): Promise<void>; // flag off + revoke + audit
```

## Steps
1. Write the gate evaluation from existing records (feature flag, tenant PIA fields, consent rows).
2. Build the opt-in consent screen and the wording versioning; bump the disclosure version.
3. Build the console toggle with step-up and refusal reasons.
4. Write the lapse watcher and wire it to the consent, PIA and config events.
5. Add the readiness integration (WO-032) and write ADR-0025.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/gates/flag.test.ts` › `mcp_client_enabled defaults to off for every tenant`
- [ ] `tests/mcp/gates/flag.test.ts` › `enabling without the chairman ruling is refused with GATE_NOT_MET`
- [ ] `tests/mcp/gates/flag.test.ts` › `enabling without pia scope client_mcp is refused`
- [ ] `tests/mcp/gates/flag.test.ts` › `enabling with an older disclosure version is refused`
- [ ] `tests/mcp/gates/flag.test.ts` › `enabling without client_ai_connection consent is refused`
- [ ] `tests/mcp/gates/flag.test.ts` › `only the founder with step-up can enable; operators and admins cannot`
- [ ] `tests/mcp/gates/flag.test.ts` › `no route can write client_mcp_ruling`
- [ ] `tests/mcp/gates/consent.test.ts` › `opt-in requires client_owner with step-up and records wording version and hash`
- [ ] `tests/mcp/gates/lapse.test.ts` › `consent withdrawal turns the flag off and revokes all client grants on the next call`
- [ ] `tests/mcp/gates/lapse.test.ts` › `wording bump pauses client MCP until re-accepted`
- [ ] `tests/mcp/gates/lapse.test.ts` › `brief grants are unaffected by client gate lapses`

## Security and privacy notes
- The ruling is config the Chairman approves at deploy, so no application user can grant the exception.
- `client_ai_connection` is separate from `model_processing`, which still governs our own model use and stays off.

## Definition of done
Global definition, plus: consent and disclosure wording files carry a visible "draft for counsel" marker; the readiness check shows the gate table.

## Report to return
`PREAMBLE.md` §9, plus: the gate table for synthetic tenants; list of events wired to the lapse watcher.
