# WO-034: Client MCP read tools

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-034 | MCP phase | M4b | WO-033, WO-028, WO-025 | one session |

## Goal
Expose the Client MCP read tools on `workers/mcp` through the thin adapter: the same `invokeTool` pipeline as HTTP, with outputs projected through the safety views, the tenant taken only from the grant, and parity with the HTTP channel proven by tests.

## Context and dependencies
- Read: `MCP.md` §6.2, §7, §3 (principles); WO-019 (tools), WO-025 (`getMetricDefinition`, channel), WO-028 (views).
- Technologist and lead engineer: the most likely mistake is adding `tenant_id` or "workspace" to tool schemas, or building a second tool layer inside the handler.

## Scope
**In:**
- Expose these tools under `client:read`: `getMoneyNumber`, `listMetrics`, `getMetricSeries`, `getMetricDefinition`, `getQualityStatus`, `listDecisionItems` (grades 2 to 5), `explainDecision`, `searchVocabulary`.
- View mappings: `MetricView`, `MetricDefinitionView`, `QualityView`, `DecisionView`, `ExplanationView`, `VocabularyMatchView`.
- Row caps and cursors.
- Golden files.
- Parity and concurrency suites.

**Out:**
- `listPresenceFindings`, reports, draft listing and usage summary.
- Resources and prompts.
- Vector search.
- Customer-personal-data views.

## Files and modules to create
- `workers/mcp/src/{index.ts,catalogue.ts}` (edit)
- `packages/mcp-safety/src/views/{metric.ts,decision.ts,vocabulary.ts}` (edit if needed)
- `tests/mcp/client/{tools.test.ts,parity.test.ts,isolation.test.ts,ids.test.ts,golden.test.ts}`

## Interfaces and types
```ts
export interface MetricView {
  metric_id: string; metric_version: string; value: number | null; unit: string; period: string;
  freshness: { as_of: string; stale: boolean }; completeness: number; quality_status: QualityStatus; evidence: EvidenceTag;
}
export interface DecisionView { dec_id: Id<'dec'>; grade: 2 | 3 | 4 | 5; grade_label: string; rule_version: string; status: DecisionStatus; summary: UntrustedText | null }
export const CLIENT_READ_TOOLS = ['getMoneyNumber', 'listMetrics', 'getMetricSeries', 'getMetricDefinition',
  'getQualityStatus', 'listDecisionItems', 'explainDecision', 'searchVocabulary'] as const;
```

## Steps
1. Register the catalogue for `client` (read tools only) and regenerate the lock.
2. Adapter path: verify, then `contextFromMcpGrant`, then entitlement (WO-029), then `invokeTool(ctx, name, input, { channel: 'mcp', grantId, requestId })`, then `project`, then labels.
3. Golden responses per tool on `ten_demo_a`, with a frozen clock.
4. Parity: the same inputs over HTTP and MCP give equal underlying results before projection, and equal input hashes in `tool_invocation`.
5. Isolation: concurrent calls with grants for tenants A and B, with B's canary seeded.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/client/tools.test.ts` › `client tool list is exactly the read set for a client:read grant`
- [ ] `tests/mcp/client/tools.test.ts` › `withheld money number returns null value with quality status`
- [ ] `tests/mcp/client/tools.test.ts` › `grade 1 items are never returned`
- [ ] `tests/mcp/client/tools.test.ts` › `list results are capped at 200 rows with a cursor`
- [ ] `tests/mcp/client/ids.test.ts` › `0 of 200 hallucinated ids are accepted over MCP`
- [ ] `tests/mcp/client/ids.test.ts` › `tenant B id via MCP returns UNKNOWN_ID, same as HTTP`
- [ ] `tests/mcp/client/isolation.test.ts` › `tenant B canary never appears in MCP results under concurrent A and B calls`
- [ ] `tests/mcp/client/parity.test.ts` › `every MCP call writes one tool_invocation with channel mcp and the HTTP input hash`
- [ ] `tests/mcp/client/golden.test.ts` › `golden responses match for every client read tool`
- [ ] `tests/mcp/client/tools.test.ts` › `no tool schema contains a tenant, workspace or client parameter`

## Security and privacy notes
- Read tools are `readOnlyHint: true` and `openWorldHint: false`.
- Decision summaries are staff- or rule-authored text, returned only as `untrusted_text`.

## Definition of done
Global definition, plus: `docs/mcp.md` documents each client tool with one synthetic example.

## Report to return
`PREAMBLE.md` §9, plus: hallucinated-ID result over MCP (must be 0 accepted); concurrency test parameters.
