# WO-030: MCP audit and observability

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-030 | MCP phase | M4a | WO-026, WO-027, WO-005 | one session |

## Goal
Every MCP call, refusals included, leaves one audit event and (for Client MCP) one `tool_invocation`, with no tokens, arguments or values. Grant lifecycles are fully evented. The Founder has a console panel with alerts, and each client owner can see what their assistants read.

## Context and dependencies
- Read: `MCP.md` §13; `DATA-MODEL.md` §4.13 (audit event; `details` rejects keys containing "token" or "name"), §4.23; WO-005, WO-025.

## Scope
**In:**
- Audit event kinds:
  - per call: `mcp.read`, `mcp.draft`, `mcp.denied`;
  - grant lifecycle: `mcp.grant.requested|approved|issued|refreshed|revoked|refresh_reuse`, `mcp.token_rejected`;
  - flags and gates: `mcp.flag.changed`, `mcp.gate.lapsed`.
- Per-call detail fields: `grant_id`, `client_app_id`, `tool`, `tool_version`, `scope`, `outcome`, `error_code`, `row_count`, `fields_returned`.
- Brief calls are audited through the control/audit path because there is no tenant `tool_invocation`.
- Console MCP panel and alert rules (cross-tenant attempt opens an incident; `UNKNOWN_ID` rate above 20% of 50 calls or refresh reuse raises a Founder notification, ASSUMED).
- Portal per-grant call log.
- Extended `secrets:residue` with a seeded synthetic bearer token.
- Structured logs with redaction.

**Out:** external log shipping or third-party monitoring.

## Files and modules to create
- `packages/audit/src/mcp-events.ts`, `packages/audit/src/alerts/mcp.ts`
- `workers/console/src/routes/mcp-activity.ts`, `apps/console/src/pages/McpActivity.tsx`
- `workers/api/src/routes/mcp-activity.ts` (client owner, own tenant)
- `tests/mcp/{audit.test.ts,alerts.test.ts,activity.test.ts}`, `tests/secrets/residue.test.ts` (edit)

## Interfaces and types
```ts
export type McpAuditKind = 'mcp.read' | 'mcp.draft' | 'mcp.denied' | 'mcp.grant.requested' | 'mcp.grant.approved'
  | 'mcp.grant.issued' | 'mcp.grant.refreshed' | 'mcp.grant.revoked' | 'mcp.grant.refresh_reuse'
  | 'mcp.token_rejected' | 'mcp.flag.changed' | 'mcp.gate.lapsed';
export interface McpCallDetails {
  grant_id: Id<'mgr'>; client_app_id: Id<'mca'>; product: 'brief' | 'client';
  tool: string; tool_version: number; scope: McpScope; outcome: ToolOutcome; error_code: ToolErrorCode | null;
  row_count: number; fields_returned: string[];       // field keys only; never values
}
export interface TokenRejectedDetails { audience_presented: string | null; reason: 'audience' | 'expired' | 'revoked' | 'malformed' | 'missing' }
```

## Steps
1. Define the event kinds and detail schemas; run the WO-005 key filter tests against them.
2. Emit from `mcp-core` (one event per call, including 401/403/404/429/ceiling) and from `mcp-auth` (lifecycle).
3. Build the alert rules and incident hook.
4. Build the console panel and the portal activity view.
5. Extend the residue scan.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/audit.test.ts` › `one audit event per call including refusals`
- [ ] `tests/mcp/audit.test.ts` › `every client MCP call writes one tool_invocation with channel mcp and the HTTP input hash`
- [ ] `tests/mcp/audit.test.ts` › `audit rows contain no token, authorization header, argument text or result values`
- [ ] `tests/mcp/audit.test.ts` › `scanning audit rows for seeded canary values finds zero hits`
- [ ] `tests/mcp/audit.test.ts` › `grant lifecycle events are written for request, approval, issue, refresh, revoke and reuse`
- [ ] `tests/mcp/alerts.test.ts` › `cross-tenant id attempt opens an incident`
- [ ] `tests/mcp/alerts.test.ts` › `high UNKNOWN_ID rate notifies the founder`
- [ ] `tests/mcp/activity.test.ts` › `client owner sees own tenant grant call log only`
- [ ] `tests/secrets/residue.test.ts` › `seeded synthetic bearer token never appears in logs, audit or test output`

## Security and privacy notes
- `fields_returned` lists keys, never values. That is the log the DPA promises to share with the client.
- The audit store is metadata only and survives tenant deletion, per Q-37.

## Definition of done
Global definition, plus: `docs/runbooks/incident.md` gains an MCP section (revoke grant, disable client app, flag off).

## Report to return
`PREAMBLE.md` §9, plus: event kinds and an example detail payload for each (synthetic).
