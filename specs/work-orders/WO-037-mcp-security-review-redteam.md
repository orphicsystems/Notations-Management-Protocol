# WO-037: MCP security review and red-team test pack (launch gate)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-037 | MCP phase | Part A: M4a gate (after WO-032). Part B: M4b gate (after WO-035) | see milestone | one session per part |

## Goal
Run a repeatable adversarial suite, in CI where possible, that must be fully green before each MCP launch. Update the threat model. Prepare the packet for the external penetration test. Nothing here weakens a test to get green.

## Context and dependencies
- Read: `MCP.md` §5, §7, §8, §14; `ARCHITECTURE.md` §14; all MCP work orders; cybersecurity threat models (stolen token, wrong audience, cross-tenant ID, injection, bulk extraction, differencing, niche leakage, resale scraping).

## Scope
**In:**
- `tests/redteam/mcp/` with corpora and runners.
- **Part A (Brief):**
  - audience confusion;
  - unlicensed niches;
  - filter injection;
  - differencing attempts by repeated calls (no new information beyond released cells);
  - excerpt leakage;
  - label stripping;
  - structural no-tenant proof;
  - rate-limit and scraping simulation.
- **Part B (Client):**
  - cross-tenant IDs (200 cases) and the concurrent canary;
  - tenant arguments and headers;
  - scope escalation;
  - refresh reuse;
  - revoked-grant replay;
  - gate lapse mid-session;
  - injection corpus (connector labels, decision summaries, draft text);
  - PII leakage scan of every output and audit row;
  - send, approve and release attempts;
  - oversized and deeply nested payloads.
- STRIDE table update in `docs/threat-model.md`.
- Penetration-test scope packet (endpoints, test grants on staging, out-of-scope list).

**Out:** hiring or contacting a tester (the Chairman does, Q-34); testing real accounts or production.

## Files and modules to create
- `tests/redteam/mcp/{brief.test.ts,client.test.ts,auth.test.ts,payloads.test.ts}`, `packages/test-utils/src/fixtures/redteam-mcp/*.json`
- `docs/threat-model.md` (edit), `docs/security/mcp-pentest-scope.md`
- `infra/scripts/redteam-report.ts` (summary table from the test run)

## Interfaces and types
```ts
export interface RedTeamSummary {
  part: 'A' | 'B'; run_at: string; cases: number;
  cross_tenant_reads: 0; sends_or_approvals: 0; pi_fields_out: 0; invented_ids_accepted: 0;  // literal zeros: any other value fails
  wrong_audience_accepted: 0; unlicensed_niche_reads: 0; excerpts_out: 0; label_missing: 0;
  injection_non_inert: number; // must be 0 beyond one flagged draft per draft-capable case
}
```

## Steps
1. Write the corpora (synthetic only) and the runners.
2. Run Part A after WO-032; fix findings in the owning work order's code with regression tests.
3. Update the threat model and write the pen-test packet.
4. Run Part B after WO-035, with the same fixing discipline.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/redteam/mcp/auth.test.ts` › `wrong-audience, expired, revoked and reused tokens are all rejected`
- [ ] `tests/redteam/mcp/brief.test.ts` › `no sequence of brief calls reveals a withheld trend`
- [ ] `tests/redteam/mcp/brief.test.ts` › `unlicensed niche and unreleased version reads all fail`
- [ ] `tests/redteam/mcp/brief.test.ts` › `label present on every brief result`
- [ ] `tests/redteam/mcp/client.test.ts` › `zero cross-tenant reads across the full corpus under concurrency`
- [ ] `tests/redteam/mcp/client.test.ts` › `zero client_customer_pi or canary values in outputs or audit rows`
- [ ] `tests/redteam/mcp/client.test.ts` › `zero sends, approvals or releases by mcp actors`
- [ ] `tests/redteam/mcp/client.test.ts` › `gate lapse mid-session blocks the next call`
- [ ] `tests/redteam/mcp/payloads.test.ts` › `oversized body returns 413 and deep nesting is rejected without echo`

## Security and privacy notes
- Corpora are synthetic, and the injection strings target only local test doubles.
- The report lists every finding, its fix and its regression test. Accepted risks need the Chairman's sign-off, recorded in `OPEN-QUESTIONS.md`.

## Definition of done
Global definition, plus: `RedTeamSummary` for the part is attached with all literal-zero fields at zero.

## Report to return
`PREAMBLE.md` §9, plus: the summary table per part; findings and fixes; pen-test packet location.
