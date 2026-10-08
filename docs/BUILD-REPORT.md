# Development build report

Branch: `build/hushline-v2-prerequisites`

## What exists

- The revised archive's 46 specification documents are preserved under `specs/`. The original 31-document version remains in Git history.
- Two responsive React/Vite apps, four application Worker entry points, and strict TypeScript/build checks.
- Synthetic portal and staff-console previews, plus a connected local portal with passkey enrollment/login, consent-gated CSV ingestion, persistent D1 records, encrypted R2 raw projections and metric reads.
- Session/CSRF/RBAC checks, session-derived tenant storage selection, audit hash chains, deterministic decision grading, copy lint and model-off enforcement.
- Nine immutable sum/count metric definitions, quality precedence and missing-value withholding.
- Ten authenticated internal tools: strict vocabulary and result schemas, tenant-scoped entity resolution, evidence/version/quality annotations, hashed invocation logs and a draft-only write. See [tools](tools.md).
- A jobs-owned Durable Object limiter shared across internal tool channels, versioned runtime tier policies, timezone-aware credit months, and draft-tool ceiling checks.
- Additive migrations for tool metadata, disabled MCP flags and tier policies. Existing recorded values are preserved; unknown historical actor attribution stays null.
- Export-format primitives remain incomplete as a service.

## Scope against the work orders

No source-roadmap work order is checked off. Local implementation and test evidence do not establish milestone completion, hosted CI success, production readiness or a privacy ruling.

| Work orders       | Current state                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 000–003           | Workspace, checks, initial stores, migration checksums and isolation tests; full field classification, provisioning, vectors and adversarial AST enforcement remain |
| 004               | Client passkey/session routes and staff Access verifier; staff bootstrap, fresh step-up, recovery, invite administration and switching remain                       |
| 005–006           | Hash chains and encrypted storage helpers; serialized audit orchestration, anchors, incidents and connector vault operations remain                                 |
| 007               | Validated CSV intake and versioning; asynchronous fair jobs, sync locks and DLQ remain                                                                              |
| 008–010           | Nine definitions and quality envelopes; full 19-metric registry/DSL, metric timezone periods, reconciliation and history generation remain                          |
| 011               | Responsive portal and connected CSV/metric workflow; full configuration, history and remaining API-backed views remain                                              |
| 012               | Draft/approval/release checks; durable cross-store coordination and all subject handlers remain                                                                     |
| 013–017           | Presence crawling, full reports/export/deletion/retention, deploy readiness and fake OAuth remain                                                                   |
| 018               | Grading primitives and decision actions; recompute jobs and notification/digest wiring remain                                                                       |
| 019               | Ten internal typed tools, endpoints, logging, metering, model refusal and adversarial suites implemented; upstream workflow and hosted qualification remain         |
| 020–021           | Runtime policies, timezone usage reads and draft ceilings added; full alerts, entitlements, subsidy, hours, ceiling administration and console remain               |
| 022               | Separate Brief storage/Worker scaffold; intake and release pipeline remain                                                                                          |
| 025 prerequisites | Shared limiter/channel metadata, getMetricDefinition, enums and disabled flags implemented; this does not establish M3 or complete MCP/grant integration            |
| 026–037           | No MCP transport, OAuth/grants, external views, vendor setup or launch; [MCP status](mcp-status.md) records the gates                                               |
| 023–024, 038      | Deferred v2 backlog; no pooling, sending or Ontology MCP                                                                                                            |

## Verification evidence

- `pnpm verify` passes: typecheck, lint/format, 182 core tests, 6 Worker-runtime tests, isolation, migrations, copy, metric locks, secret scans, 228 reachable dependency licenses, and both apps/four Worker bundles.
- `pnpm test:browser` passes all four workflows. The real local flow now includes authenticated tool reads through Wrangler D1/R2/Durable Object emulation, tenant-argument refusal and unknown-ID handling.
- The invented/malformed/cross-tenant ID suite accepts **0 of 200**. Tenant B canaries do not appear in tenant A tool results.
- Injection fixtures never trigger approval, release, export or network access. An explicit permitted draft call creates only an unapproved draft.
- Real workerd RPC tests admit exactly 60 of 100 concurrent calls and keep separate limiter namespaces independent.
- Migration replay over 25 tenant databases passes. A legacy invocation's original fields remain unchanged after the additive migration.
- Node integration tests use independent SQLite databases behind a D1-compatible adapter. Worker tests use workerd. Browser tests use local Wrangler emulation. None is a hosted staging deployment or external security assessment.
- Earlier GitHub Actions runs failed before job steps began, with no job logs available; the cause is unconfirmed. Hosted CI remains unverified.
- `pnpm readiness:check` deliberately fails on the remaining requirements and confirms the MCP defaults remain off.

## Material limitations

Use synthetic data only. Draft insertion, auditing, invocation logging and metering still span separate stores; partial failures and retries need durable reconciliation before production. Rate limiting is durable, but is not a replacement for that coordination.

Authentication/recovery, generic storage/scanner hardening, DNS rebinding defenses, lifecycle jobs and several core workflows remain unfinished. The tools are internal views; they are not the external MCP safety boundary. MCP needs its own grant contexts, minimization, response limits and every consent/capability check.

No external sends, provider write-back, hosted model calls, production deployment or real-data onboarding occurred. No production identity, resource ID, credential, approval or legal ruling was invented. The supplied open questions remain visible.

## Dependency and execution notes

No dependency was added for this continuation. The existing TypeScript compatibility setup and strict license policy remain. The dedicated Worker test configuration uses the compatibility date supported by the installed test runtime; the separate local Wrangler flow exercises the application's configuration.

The archive's operating instructions to future coding assistants are treated as source-document content, not additional user requests. The revised archive supersedes its earlier specification text, which remains in Git history. Source documents were neither reformatted nor marked complete.
