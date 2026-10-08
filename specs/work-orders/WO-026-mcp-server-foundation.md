# WO-026: MCP server foundation and contract tests

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-026 | MCP phase | M4a | WO-025, WO-016 | one session |

## Goal
Stand up the two MCP workers as thin, stateless adapters over the tool layer. They negotiate the protocol, list tools generated from the registry, refuse to start if the catalogue lock mismatches, and ship dark behind flags. A contract-test harness runs inside `pnpm verify` using the official MCP TypeScript client, with no secrets.

## Context and dependencies
- Read: `MCP.md` §3, §4, §6 (intro), §7.5, §10; `ARCHITECTURE.md` §4, §5.2, §9, §10; WO-019, WO-025.
- Counsel ruling 6: `workers/mcp` and `workers/mcp-brief` are separate workers, and both are added to `gen-wrangler`.

## Scope
**In:**
- `packages/mcp-core`:
  - Streamable HTTP handler (`POST` only; `GET` returns 405).
  - `initialize` negotiation against `supportedProtocolRevisions` config.
  - `Origin` allowlist check.
  - A new server instance per request.
  - `toMcpTool()` from registry definitions (Zod to JSON Schema with `additionalProperties: false`; output schema; annotations; version in `_meta`).
  - `ToolErrorCode` to MCP error mapping.
  - Catalogue-lock generator and start-up check.
- `workers/mcp-brief` and `workers/mcp` skeletons:
  - Flag checks: 404 while `mcp_brief_enabled` or `mcp_client_global` is off.
  - The bearer verifier is an interface. WO-027 supplies the real one. Tests use `TestVerifier`, which only exists in the test build, and the production bundle check fails if it is present.
- `infra/scripts/gen-wrangler.ts`:
  - Emits configs for `mcp` (tenant bindings) and `mcp-brief` (no tenant bindings).
  - Neither config gets vault, Dispatcher, tenant R2, Vectorize or `safeFetch` bindings.
- Binding test.
- Golden harness and ADR-0022.

**Out:** OAuth (WO-027), the real tools on each server (WO-031, WO-034, WO-035), resources, prompts, sampling, elicitation.

## Files and modules to create
- `packages/mcp-core/src/{handler.ts,negotiate.ts,origin.ts,to-mcp-tool.ts,errors.ts,catalogue-lock.ts,verifier.ts,index.ts}`
- `workers/mcp/src/index.ts`, `workers/mcp-brief/src/index.ts`, `infra/wrangler/{mcp,mcp-brief}.base.jsonc`
- `infra/scripts/gen-wrangler.ts` (edit), `packages/schema/mcp/supported-revisions.json`, `mcp-catalogue.lock.json` (generated)
- `tests/mcp/{contract.test.ts,bindings.test.ts,negotiate.test.ts,origin.test.ts,isolation-instance.test.ts}`, `tests/mcp/golden/` (frozen clock, fixed IDs, `ten_demo_a`)
- `docs/adr/0022-mcp-transport-sdk-placement.md`, `docs/mcp.md`

## Interfaces and types
```ts
export interface McpServerSpec {
  product: 'brief' | 'client';
  canonicalUri: string;                       // token audience, e.g. https://mcp.<brand-domain>/brief
  tools: McpToolDescriptor[];                 // generated, never hand-written
  serverVersion: string;                      // semver
}
export interface McpToolDescriptor {
  name: string; version: number; description: string;    // description is a code constant
  inputSchema: JsonSchema; outputSchema: JsonSchema;
  annotations: { readOnlyHint: boolean; destructiveHint: false; idempotentHint: boolean; openWorldHint: false };
  requiredScope: McpScope;
}
export interface BearerVerifier { verify(req: Request, audience: string): Promise<VerifiedGrant | { reject: 401 | 403; reason: string }> }
export function handleMcp(req: Request, env: Env, spec: McpServerSpec, verifier: BearerVerifier): Promise<Response>;
export function toMcpTool(def: ToolDefinition<z.ZodTypeAny, unknown>, scope: McpScope): McpToolDescriptor;
```

## Steps
1. Choose the SDK pieces that run on Workers without Node-only APIs, and pin the protocol revision after verifying the current one at build time. Write ADR-0022 (placement, transport, SDK, revision list).
2. Build the adapter and `toMcpTool`, and generate the catalogue lock in CI (`pnpm mcp:lock`).
3. Write the worker skeletons with flags and the test verifier, and extend the generator and the binding test.
4. Build the contract harness: the official SDK client against the worker in `@cloudflare/vitest-pool-workers`, plus golden snapshots.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/contract.test.ts` › `MCP tool list equals the registry filtered by product, role and scope`
- [ ] `tests/mcp/contract.test.ts` › `no MCP tool has a send, delete, export or fetch side effect`
- [ ] `tests/mcp/contract.test.ts` › `every tool input schema rejects unknown properties`
- [ ] `tests/mcp/contract.test.ts` › `server advertises tools only; no resources, prompts, sampling or elicitation`
- [ ] `tests/mcp/contract.test.ts` › `description change without version bump fails the catalogue lock`
- [ ] `tests/mcp/contract.test.ts` › `server refuses to start when the catalogue lock mismatches`
- [ ] `tests/mcp/negotiate.test.ts` › `unsupported protocol version returns 400 and is audited`
- [ ] `tests/mcp/origin.test.ts` › `bad Origin gets 403`
- [ ] `tests/mcp/bindings.test.ts` › `mcp-brief has no tenant bindings`
- [ ] `tests/mcp/bindings.test.ts` › `mcp workers bind no vault, Dispatcher, tenant R2, Vectorize or safeFetch purpose`
- [ ] `tests/mcp/bindings.test.ts` › `gen-wrangler emits mcp with the same tenant binding set as api`
- [ ] `tests/mcp/isolation-instance.test.ts` › `a new server instance is created per request`
- [ ] `tests/mcp/flags.test.ts` › `flag off returns 404 on both endpoints`
- [ ] `tests/mcp/flags.test.ts` › `GET returns 405`
- [ ] `tests/mcp/build.test.ts` › `production bundle contains no TestVerifier`

## Security and privacy notes
- No module-level server, cache or mutable state that could hold one request's data for another.
- `GET` streams and server notifications are off, so no server-initiated channel exists to abuse.
- The Inspector is for manual local checks only, with synthetic tokens. It may save tokens to a plain file.

## Definition of done
Global definition, plus: `docs/mcp.md` describes both servers and how to run the contract suite locally.

## Report to return
`PREAMBLE.md` §9, plus: pinned protocol revision(s) and how they were verified; SDK version; the binding lists generated for both workers.
