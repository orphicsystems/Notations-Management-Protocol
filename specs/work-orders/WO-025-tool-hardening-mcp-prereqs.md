# WO-025: Shared tool-layer hardening and MCP prerequisites

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-025 | MCP phase | M4a | M3 exit (WO-000 to WO-022 verified), especially WO-005, WO-019, WO-020 | one session |

## Goal
Prepare the existing tool layer so MCP can be a thin adapter: add a channel and new outcomes to tool logging, put rate limiting into the shared `invokeTool` path (HTTP and MCP get it together), add the `mcp_client` actor, the new enums, capabilities and flags, and the `getMetricDefinition` tool. No MCP endpoint yet.

## Context and dependencies
- Read: `MCP.md` §1, §3 (principles), §6.2, §9; `DATA-MODEL.md` §2, §4.23 (`tool_invocation`, `feature_flag`), §4.25 (MCP entities); WO-019, WO-020.
- Gaps found by the lead engineer: `tool_invocation` has no channel and only `ok|rejected`; no rate limits exist outside login and redeem; the `Meter` enum has no read-call meter.

## Scope
**In:**
- Additive migrations:
  - `tool_invocation.channel` (`http` | `console` | `mcp`).
  - Outcome adds `rate_limited` and `ceiling`.
  - `actor_type` adds `mcp_client`.
  - `outbound_draft.created_by_kind` adds `mcp_client`.
- Enum additions (`DATA-MODEL.md` §2): `Meter` adds `mcp_calls` and `brief_mcp_calls`; `ConsentPurpose` adds `client_ai_connection`; `ApprovalKind` adds `mcp_access`.
- `tiers.json` capabilities `mcp_brief` and `mcp_client`, seeded off for Core (ASSUMED).
- Feature-flag keys, all defaulting to off: `mcp_brief_enabled`, `mcp_client_global`, `mcp_client_enabled` (tenant scope) and `client_mcp_ruling`.
- `packages/tools/src/limit.ts`: a limiter called inside `invokeTool` before the handler. Keys are tenant, actor and (later) grant. It is backed by a `RateLimiter` Durable Object reached through `tenant-db`. Limits come from config.
- `invokeTool` gains an `InvokeOptions { channel, grantId? }` parameter.
- New registry tool `getMetricDefinition`.
- ADR-0021.

**Out:** MCP endpoints, OAuth, brief tools (WO-031), grant tables (WO-027).

## Files and modules to create
- `infra/migrations/control/00NN_mcp_enums_flags.sql`, `infra/migrations/tenant/00NN_tool_invocation_channel.sql`
- `packages/schema/src/enums.ts` (edit), `packages/schema/tiers.json` (edit), `packages/schema/limits.json` (new; ASSUMED values)
- `packages/tools/src/{limit.ts,invoke-options.ts}`, `packages/tools/src/tools/getMetricDefinition.ts`
- `workers/jobs/src/do/RateLimiter.ts`
- `tests/tools/limit.test.ts`, `tests/tools/channel.test.ts`, `tests/tools/getMetricDefinition.test.ts`
- `docs/adr/0021-shared-tool-limiter-and-channels.md`

## Interfaces and types
```ts
export type ToolChannel = 'http' | 'console' | 'mcp';
export type ToolOutcome = 'ok' | 'rejected' | 'rate_limited' | 'ceiling';
export interface InvokeOptions { channel: ToolChannel; grantId?: Id<'mgr'>; requestId?: string }
export type ToolErrorCode = 'INVALID_INPUT' | 'UNKNOWN_ID' | 'UNKNOWN_VOCABULARY' | 'FORBIDDEN_ROLE'
  | 'TOOL_NOT_FOUND' | 'RATE_LIMITED' | 'CEILING_REACHED' | 'INSUFFICIENT_SCOPE';
export interface LimitRule { key: 'grant_minute' | 'grant_day' | 'tenant_day' | 'tenant_draft_hour'; max: number; windowSeconds: number }
export function checkLimits(ctx: TenantContext, opts: InvokeOptions, sideEffect: 'none' | 'draft'): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }>;
export function invokeTool(ctx: TenantContext, name: string, rawInput: unknown, opts: InvokeOptions): Promise<ToolResult<unknown> | ToolError>;
```
The pipeline order becomes: parse, then vocabulary, then **limit**, then resolve, contextualize, handler, annotate, log, meter. A rejected call is logged with the right outcome and meters zero.

## Steps
1. Write the migrations and enum edits, and regenerate types.
2. Add the limiter DO and `checkLimits`, and wire them into `invokeTool` for every channel. Existing HTTP callers pass `channel: 'http'` or `'console'`.
3. Add `getMetricDefinition` (input `metric_id` from the vocabulary plus an optional version; output the immutable definition).
4. Seed the capabilities and flags, and add the readiness-check lines for the new flags (all off).
5. Write ADR-0021.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/tools/channel.test.ts` › `every invocation records its channel`
- [ ] `tests/tools/channel.test.ts` › `existing WO-019 suites pass unchanged over the http channel`
- [ ] `tests/tools/limit.test.ts` › `call over the per-minute limit returns RATE_LIMITED with retry-after`
- [ ] `tests/tools/limit.test.ts` › `rate limited calls are logged as rate_limited and meter zero`
- [ ] `tests/tools/limit.test.ts` › `limits apply identically on http and mcp channels`
- [ ] `tests/tools/getMetricDefinition.test.ts` › `unknown metric id returns UNKNOWN_VOCABULARY`
- [ ] `tests/tools/getMetricDefinition.test.ts` › `definition is returned with id at version and effective dates`
- [ ] `tests/usage/capabilities.test.ts` › `mcp capabilities are read from tier_policy and no code branches on tier names`
- [ ] `tests/flags/mcp-flags.test.ts` › `all mcp flags default to off`

## Security and privacy notes
- The limiter stores counters only (key hash, window, count). It holds no arguments.
- Adding the outcome and channel columns must not change any existing `tool_invocation` row; the migrations are additive and forward-only.

## Definition of done
Global definition, plus: `docs/tools.md` lists `getMetricDefinition`; `docs/assumptions.md` lists every limit value.

## Report to return
`PREAMBLE.md` §9, plus: migration list; limit values used; confirmation that every existing WO-019 test passed unchanged.
