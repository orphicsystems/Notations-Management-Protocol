# WO-032: MCP staging, runbooks, readiness and rollback

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-032 | MCP phase | M4a | WO-031, WO-016 | half session |

## Goal
MCP ships dark and can be switched on, smoke-tested and rolled back without a deploy. Staging is reachable only through Cloudflare Access, and the readiness check reports every MCP flag, grant count and gate.

## Context and dependencies
- Read: `MCP.md` §4 (dark launch), §14; `ARCHITECTURE.md` §7, §10; WO-016 (deploy, readiness, rollback runbook).

## Scope
**In:**
- Wrangler route templates for `mcp.<brand-domain>/brief` and `/client` per brand and environment (hushline only in v1).
- The staging MCP host behind Access. The smoke script uses an Access service token and a synthetic grant.
- `pnpm mcp:smoke` (initialize, tools/list, one call per Brief tool, one denied call).
- Readiness items, listed and marked `manual` where a person must decide:
  - flags;
  - DCR absent;
  - capabilities advertised;
  - binding lists;
  - catalogue lock;
  - limits configured;
  - tenants with `mcp_client_enabled` and their gate records.
- `docs/runbooks/mcp.md`: enable, disable, revoke all, disable client app, rollback, incident.

**Out:** running any deploy or creating any resource. The Chairman runs scripts.

## Files and modules to create
- `infra/wrangler/routes/mcp.*.jsonc` (templates, placeholders only), `infra/scripts/mcp-smoke.ts`
- `infra/scripts/readiness.ts` (edit)
- `docs/runbooks/mcp.md`, `docs/runbooks/rollback.md` (edit)
- `tests/mcp/readiness.test.ts`, `tests/mcp/smoke.test.ts` (against local `wrangler dev`)

## Interfaces and types
```ts
export interface McpReadiness {
  mcp_brief_enabled: boolean; mcp_client_global: boolean; client_mcp_ruling: string | null;
  dcr_endpoint_absent: boolean; capabilities: string[];         // must equal ['tools']
  forbidden_bindings: string[];                                  // must be empty
  catalogue_lock_ok: boolean; limits_configured: boolean;
  client_enabled_tenants: { tenant_key: string; gates: Record<'ruling' | 'pia' | 'disclosure' | 'opt_in', boolean> }[];
}
```

## Steps
1. Write the route templates and the Access requirement for staging.
2. Write the smoke script and its local test.
3. Add the readiness additions and tests.
4. Write the runbooks, with a rollback drill on local: flag off, verify 404, revoke all, verify 401.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/readiness.test.ts` › `readiness fails when mcp_client_global is on without a recorded ruling`
- [ ] `tests/mcp/readiness.test.ts` › `readiness fails when any tenant has mcp_client_enabled with a missing gate`
- [ ] `tests/mcp/readiness.test.ts` › `readiness fails when capabilities other than tools are advertised`
- [ ] `tests/mcp/readiness.test.ts` › `readiness lists forbidden bindings and fails if any exist`
- [ ] `tests/mcp/smoke.test.ts` › `smoke passes against local brief server with a synthetic grant`
- [ ] `tests/mcp/smoke.test.ts` › `flag off returns 404 and revoke all returns 401 on the next call`

## Security and privacy notes
- Templates contain placeholders only: no account IDs, hostnames of real tenants, or tokens.
- Staging uses synthetic tenants only.

## Definition of done
Global definition, plus: the runbook is reviewed against the readiness output.

## Report to return
`PREAMBLE.md` §9, plus: readiness output on local (synthetic); rollback drill transcript summary.
