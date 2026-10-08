# Typed tools

The authenticated routes are `POST /api/tools/:name` (client session) and `POST /staff/tools/:name` (staff session plus Cloudflare Access). Both require same-origin CSRF validation. Send the tool input itself as the JSON body; channel, tenant and actor are supplied by the server.

| Tool                 | Version | Input                                                                   | Side effect       |
| -------------------- | ------- | ----------------------------------------------------------------------- | ----------------- |
| getMoneyNumber       | 1       | Empty object                                                            | None              |
| listMetrics          | 1       | Optional registered metric_ids                                          | None              |
| getMetricSeries      | 1       | Registered metric_id, from, to; limit 1–200                             | None              |
| listDecisionItems    | 1       | Optional grades and status; limit 1–200                                 | None              |
| explainDecision      | 1       | decision_id                                                             | None              |
| createOutboundDraft  | 1       | channel, recipient_label, subject, body; optional template_version_hash | Creates one draft |
| getQualityStatus     | 1       | Optional registered metric_id                                           | None              |
| listPresenceFindings | 1       | audit_id; limit 1–200                                                   | None              |
| searchVocabulary     | 1       | category and optional query                                             | None              |
| getMetricDefinition  | 1       | Registered metric_id and optional version                               | None              |

The vocabulary comes from the existing schema and nine-metric registry. No additional metric definitions are claimed. Series reads return stored history only; they do not generate a history or fill missing values. Decision explanations require the definition version recorded in the decision snapshot; missing or unavailable versions are refused.

Every input schema rejects unknown properties. A tenant, workspace or client selector is refused and audited. Entity IDs resolve only through the session tenant's physically separate D1 database. Unknown and cross-tenant IDs both return `UNKNOWN_ID`.

The shared pipeline validates the tool and role, parses the input, checks the vocabulary, consumes a durable rate-limit admission, resolves IDs, attaches canonical definitions, executes the handler, validates the result, adds evidence/version/quality/source annotations, logs hashes and outcomes, then meters successful draft creation. Result schemas project explicit fields. Presence observations remain labelled untrusted text and are never interpreted as instructions.

There is no tool for sending, approval, release, deletion, export, arbitrary SQL, arbitrary queries, or fetching URLs. A draft remains in `draft` state, tagged `agent_tool`; the existing human review and release path is unchanged. Client viewers cannot draft. Staff reads still require assignment or approved break-glass through the context factory.

## Limits and credits

ASSUMED defaults in `packages/schema/limits.json`: 60 calls per actor per minute, 1,000 per actor per day, 3,000 per tenant per day, and 10 draft admissions per tenant per hour. HTTP and console calls share the same counters. Validly parsed calls consume admission before ID resolution, so repeated unknown IDs do not bypass limiting. Rejected input at the transport/schema boundary does not consume a counter.

Counters use fixed windows and contain hashed keys, counts and timestamps only. A jobs-owned SQLite Durable Object serializes admissions for one tenant. Missing bindings fail closed. The local API entry point exports the same class for Wrangler emulation; production templates bind the jobs-owned namespace. An alarm removes expired counters.

Requests are capped at 64 KiB. Rate-limited calls return HTTP 429 and `Retry-After`; no handler runs and no credits are charged. Drafts are optional work and are refused at the current tier policy's monthly credit allowance. Reads remain available. Credit months follow the tenant's IANA timezone. Each successful draft costs the existing ASSUMED one `agent_actions` credit.

Invocation rows are append-only and include registered tool/version, actor, channel, input hash, outcome, safe error code and server request ID. Unknown tool names are recorded as `unknown`, avoiding raw attacker-controlled names. Argument values, result values, recipients and draft bodies are not written to invocation or audit logs. Auth/CSRF/body-size refusals happen before a tool context exists and use the HTTP boundary rather than the invocation table.

## Current boundaries

This is an internal HTTP/console tool implementation, not an MCP server. The `mcp` channel is explicitly refused. There is no grant verification, OAuth server, MCP transport or external assistant connection. All MCP flags default off. Capability flags alone cannot enable MCP.

Draft creation, audit writes, invocation logging and credit events span separate stores. Distributed transaction/retry reconciliation remains a production prerequisite; the successful return path verifies logging and metering, but a storage failure after draft insertion can leave a draft requiring reconciliation. Retrying draft creation is not idempotent. Rate limiting is shared and durable; it does not solve that separate lifecycle problem.

Read tools expose internal workspace fields. They are not a substitute for the drop-by-default external MCP views, response-size limits, consent gates and security review specified in WO-028 onward. The model gateway always refuses model calls.
