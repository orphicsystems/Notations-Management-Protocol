# MCP phase: Hushline Management over the Model Context Protocol

Status: DRAFT for the Chairman's review, Oct 8 2026 (ET). Prepared by Counsel from `MCP_BRIEF.md`, all five MCP member reviews and Counsel's MCP rulings (§15). Binding on the coder once approved. Work orders WO-025 to WO-038 implement it and cite its sections.

**Start condition.** The MCP phase starts only after WO-000 to WO-022 are merged and verified (M3 exit criteria in `ROADMAP.md`). Inside the phase, **the Market Brief MCP is built first** (M4a). **Client MCP** (M4b) is built behind a per-tenant flag that is **off by default** and can be switched on for a tenant only after the gates in §2.2.

## 1. What changes and what does not

After M3 the platform has typed, tenant-checked tools (WO-019), an approval gate (WO-012), metering (WO-020) and the Market Brief (WO-022). The MCP phase lets an AI assistant call a small, fixed subset of those tools over the Model Context Protocol. It is a new door into the same rooms with the same locks:
1. **No cross-tenant reads.** A Client MCP grant is bound to exactly one tenant at consent. The tenant comes from the grant row on the server, never from a tool argument, header or path.
2. **Nothing outbound without the Founder.** The only MCP write creates a WO-012 draft. MCP actors can never approve, release, send, export, delete, connect, or change consents or flags.
3. **Model-bound output is untrusted, and so is model-sent input.** Outputs are structured, minimised by default and labelled. Inputs use strict schemas, a vocabulary check and ID resolution.
4. **Least privilege, per-client credentials, rate limits and full audit** on every call, refusals included.
5. **Entitlements are checked on every call** through `tier_policy` capabilities, `brief_licence`, consents, flags and grant status. They are never baked into a credential, and code never branches on tier names (WO-020 lint).
6. **No token passthrough** and **no generic query, SQL, search-everything or fetch tool**, even where an assistant vendor suggests one.

## 2. The three products

| Product | Who (capability) | Exposes | Writes | Track |
|---|---|---|---|---|
| **Market Brief MCP** | Tenants with capability `mcp_brief` and an active `brief_licence` for a niche with a released brief; hushline deployment only | Fixed, Founder-released brief versions per licensed niche, chosen with enum selectors only. Public-source aggregates; pooled client aggregates only after WO-023 (§8) | None | **M4a, built first** |
| **Client MCP** | Tenants with capability `mcp_client` **and** tenant flag `mcp_client_enabled=true` (§2.2); hushline deployment only in v1 | The tenant's own metrics as envelopes, metric definitions, decision queue with explanations, vocabulary search, one draft tool | Draft only (`createOutboundDraft`) | **M4b, gated** |
| **Ontology MCP** | Public | Public schema only: static hashed JSON first, then a local stdio server | None | Later (v2), WO-038 |

Seed values in `packages/schema/tiers.json` (config, ASSUMED): `mcp_brief` on for Command and Partner; `mcp_client` on for Operator, Command and Partner; both off for Core (Q-43). The creator deployment sets both off and has no MCP hostname in v1 (Q-44). There is no staff MCP.

### 2.1 Conflict with Q-3, WO-019 and the never-do rule: resolved
`PREAMBLE.md` §5.5, the README never-do list and Q-3 barred client data from any hosted model or outside AI service, and WO-019 listed MCP exposure as out of scope. Client MCP sends a tenant's data to an assistant the client picks. **Resolution (Counsel ruling, Oct 8 2026):** the bar stays, with one exception. Client data may reach an outside AI service only through Client MCP, only for a tenant that has cleared every gate in §2.2, and only at the client's instruction. Our own model mode stays `off`. PREAMBLE §5.5, the README never-do list, Q-3 and the WO-019 scope line are updated to say exactly this. The Market Brief MCP serves public and aggregated data only and needs no exception.

### 2.2 Client MCP enablement gates (all four, per tenant)
`mcp_client_enabled` is a tenant-scope `feature_flag`, default `false`. While false, the Client MCP endpoint returns 404 for that tenant's grants, and the portal does not offer Client MCP. Only the Founder can switch it on, with step-up, in the console. The API refuses (`GATE_NOT_MET`, audited) unless all of these are recorded:
1. **Chairman's ruling** permitting Client MCP (Q-38), recorded as global flag `client_mcp_ruling` holding the ruling date and reference. Admins cannot set it; it is set by the deploy-time config the Chairman approves.
2. **Privacy impact assessment** covering the Client MCP flow: tenant `pia_status='approved'` with `pia_scope` including `client_mcp`. This covers the Quebec Law 25 s.17 assessment where the tenant is in Quebec (Q-35, Q-42).
3. **Updated disclosure accepted:** the tenant's current `data_location_disclosure` consent is at or above the wording version that contains the MCP and outside-AI section (`ARCHITECTURE.md` §13).
4. **The client's written opt-in:** an active consent record with purpose `client_ai_connection`, granted by a client_owner with step-up. The wording names outside AI processing, the client's control of its vendor's location, retention and training settings, and our duties stopping at the MCP boundary.

The flag goes back to `false` automatically, and every Client MCP grant for that tenant is revoked, if any gate lapses: the consent is withdrawn, the wording is bumped and not re-accepted, the PIA status changes, or the ruling flag is cleared. The readiness check lists every tenant with the flag on, together with its four gate records.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Assistants["Assistant chosen by the client"]
    A1[ChatGPT]
    A2[Claude]
    A3[Grok or other MCP client]
  end
  subgraph Workers["Cloudflare Workers, hushline deployment"]
    AS["workers/api: OAuth authorization server,<br/>consent screen, Connected assistants page"]
    MB["workers/mcp-brief: Market Brief MCP (M4a)<br/>NO tenant bindings; control + audit + brief D1 read-only"]
    MC["workers/mcp: Client MCP (M4b)<br/>tenant D1 bindings via gen-wrangler;<br/>no vault, no Dispatcher, no R2 tenant prefix"]
    CON["workers/console: grants, mcp_access approvals,<br/>flags, MCP activity"]
  end
  subgraph Packages
    MAUTH["packages/mcp-auth: bearer verify, audience,<br/>scopes, grant checks"]
    MCORE["packages/mcp-core: protocol adapter,<br/>toMcpTool, catalogue lock, Origin check"]
    MSAFE["packages/mcp-safety: drop-by-default views,<br/>untrusted_text, labels"]
    TOOLS["packages/tools (WO-019): invokeTool =<br/>parse, vocabulary, resolve, limit, contextualize,<br/>annotate, log, meter"]
    BTOOLS["packages/tools/brief: invokeBriefTool<br/>(licence-scoped, no tenant store)"]
    APR["packages/approvals (WO-012)"]
    USE["packages/usage (WO-020)"]
    AUD["packages/audit (WO-005)"]
    TDB["packages/tenant-db: only storage access;<br/>contextFromMcpGrant, briefContextFromGrant"]
  end
  A1 & A2 & A3 -- "Streamable HTTP + Bearer" --> MB
  A1 & A2 & A3 -- "Streamable HTTP + Bearer" --> MC
  A1 & A2 & A3 -. "browser sign-in, PKCE" .-> AS
  MB --> MAUTH --> MCORE --> MSAFE
  MB --> BTOOLS --> TDB
  MC --> MAUTH
  MC --> MCORE
  MC --> TOOLS --> TDB
  TOOLS -- "createOutboundDraft only" --> APR
  TOOLS --> USE
  TOOLS --> AUD
  BTOOLS --> USE
  BTOOLS --> AUD
  AS --> TDB
  CON --> TDB
```

Principles:
- **One tool layer, thin adapter.** `packages/mcp-core` does four things: verify the bearer token (through `mcp-auth`), build the context, list tools generated from the registry, and call `invokeTool(ctx, name, rawInput)` or `invokeBriefTool`. It maps `ToolResult` to `structuredContent` and `ToolErrorCode` to MCP tool errors. **It must not reimplement** schema or vocabulary validation, ID resolution, role checks, tenant resolution, draft creation, `tool_invocation` logging, audit, metering, copy lint or rate limiting (lead engineer). A tool that is not in a registry cannot be exposed.
- **Rate limiting lives in the shared `invokeTool` path** so HTTP tools and MCP get it together (WO-025).
- **New sealed context factories in `tenant-db`:** `contextFromMcpGrant(env, verifiedGrant)` (actor `mcp_client`; tenant from the grant row) and `briefContextFromGrant(env, verifiedGrant)` (no tenant store; licensed niches only). Both re-check grant, membership, tenant status, capability, flags and consents on every call. `ARCHITECTURE.md` §5.3 gains the MCP row.
- **A new MCP server instance per request.** Never share one at module level: a shared instance can leak one client's response to another.
- **Separate workers with minimal bindings** (Counsel ruling 6; see §15 for the lead engineer's alternative). `gen-wrangler` generates `workers/mcp` (tenant D1 bindings, control D1, audit Durable Object) and `workers/mcp-brief` (control D1, audit, brief D1 read-only, **no tenant bindings**). **Neither binds the vault, the Dispatcher, tenant R2, Vectorize, Queues producers for outbound, or any `safeFetch` purpose.** A binding test enforces this.
- **Hostnames:** `mcp.<brand-domain>`, a separate host from the portal so the host-only session cookie is never sent. Canonical resource URIs are `https://mcp.<brand-domain>/brief` and `https://mcp.<brand-domain>/client`, routed to the two workers. The canonical URI is the token audience. MCP endpoints accept only a bearer token, never a cookie.
- **Authorization server state lives in control D1** through `controlStore`. No KV namespace: KV is not in the stack, storage bindings outside `tenant-db` fail CI, and KV's eventual consistency would delay revocation. This rules out `@cloudflare/workers-oauth-provider` as packaged (it needs KV) unless an ADR justifies a narrow exemption.

## 4. Transport and hosting
- **Remote only**, Streamable HTTP, one endpoint per server. `POST` carries JSON-RPC. `GET` answers 405 because v1 sends no server-initiated messages. There is no legacy SSE-only endpoint and no stdio package for Brief or Client MCP. Stdio is reserved for the later Ontology MCP.
- **Stateless:** no session Durable Object. Each request is authorised from its bearer token. If the SDK issues an `Mcp-Session-Id`, it is random, bound to grant and audience, and never used for authorisation.
- **`Origin` validated** against an allowlist (absent or allowlisted only). A bad `Origin` gets 403.
- **Protocol revision.** Negotiate in `initialize` against a configured list of supported revisions. The lead engineer reports the current revision as 2026-07-28; **verify at build time** and record it in ADR-0022. An unsupported `MCP-Protocol-Version` gets 400 and an audit event.
- **SDK:** the official MCP TypeScript SDK (MIT) for the server adapter and as the CI client inside `@cloudflare/vitest-pool-workers`. The MCP Inspector is a manual local check against `wrangler dev` with synthetic tokens only.
- **Capabilities advertised:** `tools` only (`listChanged: false`). **Not used in v1:** resources, prompts, sampling, elicitation, roots, completions, logging-to-client, server notifications. Resources would be a second read path around the tool pipeline.
- **Limits (ASSUMED, config):** request body 64 KB; response 256 KB; at most 200 rows per list result, with a cursor; 10 s per call.
- **Dark launch:** global flags `mcp_brief_enabled` and `mcp_client_global` default to false, and the endpoint returns 404 while off. Staging deploys on every merge, so the routes ship dark. The staging MCP host sits behind Cloudflare Access, and its smoke script uses an Access service token. Rollback: flag off (no deploy), revoke grants, then roll back code per the runbook.

## 5. Authentication, authorisation and scopes

### 5.1 OAuth model (MCP authorization specification; re-verify at WO-027)
- MCP servers are OAuth 2.1 **resource servers**. Our authorization server lives in `workers/api` and reuses WO-004 passkey login. **Consent requires client_owner passkey step-up** (5 minutes, as for approvals and scope changes).
- Each MCP server publishes Protected Resource Metadata (RFC 9728). The authorization server publishes RFC 8414 metadata. No token: 401 with a `WWW-Authenticate` challenge carrying `resource_metadata`.
- Authorization code flow only, with **PKCE S256 required** and the **`resource` parameter (RFC 8707) required** on authorize and token requests. Exact redirect-URI match and `state` required. Bearer header only: a token in a query string or cookie is rejected.
- **Audience check on every request.** A token works only at the canonical URI it was issued for, so a Brief token at Client MCP gets 401 and is audited. This is the most likely coder mistake (cybersecurity review): generic bearer middleware checks validity and expiry only.
- **No token passthrough.** MCP tokens are never forwarded anywhere, and MCP workers have no outbound fetch purpose at all.
- **Client registration:** pre-registered clients only. Each supported assistant gets one `mcp_client_app` row (redirect URIs, display label, status), created by an admin with Founder approval. Dynamic Client Registration is off. Client ID Metadata Documents are deferred to v2 because they need outbound fetches.
- **Per-connection credentials:** each consent creates one `mcp_grant` bound to one tenant, one user, one client app, one audience and one scope set. Tokens are opaque 256-bit random values stored as SHA-256 hashes. The audit field is named `grant_id`, because WO-005 rejects keys containing "token".
- **Founder approval:** a new grant stays `pending_approval` until the Founder approves approval kind `mcp_access` with step-up. No token is issued before approval.

### 5.2 Token lifetimes and revocation (consistent with the session rules)
The browser session rule is 8 hours absolute and 30 minutes idle, with step-up for sensitive actions. MCP credentials mirror it:
| Credential | Lifetime | Rule |
|---|---|---|
| Access token | 10 minutes | opaque; hash looked up on every request |
| Refresh token | single use; rotated on every refresh | reuse of a spent refresh token revokes the whole family and audits `refresh_reuse` |
| Refresh family (one sign-in) | **8 hours absolute, 30 minutes idle**, same as a client session | when it ends, the assistant sends the owner back to sign in with a passkey; no new Founder approval while the grant is active |
| Grant (the approved connection) | until revoked; re-consent with step-up every 90 days (ASSUMED) or on a wording bump | scope increase = new grant and new Founder approval |
Longer refresh families (for example 7 days idle and 30 days absolute, the cybersecurity proposal) need a Chairman ruling (Q-39).

**Revocation** takes effect on the next request, because the grant row is re-read on every call with no cache. The client owner revokes their own tenant's grants; the Founder revokes any. A grant family is killed by every trigger that ends a client session (logout-everywhere, user disabled, membership removed, role change), plus: tenant `suspended`/`offboarding`/`deleting`; capability lost; flag off or any §2.2 gate lapsing; consent withdrawn; client app disabled; refresh reuse. Tenant deletion revokes all grants as its first step.

### 5.3 Scopes (deny by default)
| Scope | Product | Who can grant | Allows |
|---|---|---|---|
| `brief:read` | Brief | client_owner | brief tools for niches in active `brief_licence` rows. The niche is never part of a scope or argument-granted right |
| `client:read` | Client | client_owner | Client read tools, minimised output |
| `client:draft` | Client | client_owner, opt-in, step-up | `createOutboundDraft` only (WO-012 draft; never approve, release or send) |
| `ontology:read` | Ontology | none (public, later) | public schema |
There are no admin, approval, release, export, deletion, connector, consent, flag, cross-tenant or customer-personal-data scopes. A call outside the grant's scope gets 403 `insufficient_scope`, and a tool outside the scope is not listed. `client_viewer` users cannot create grants in v1 (Q-41).

## 6. Catalogue

Every MCP tool carries a strict `inputSchema` (`additionalProperties: false`, built from the WO-019 Zod schemas and `vocabulary.ts` enums), an `outputSchema` with `structuredContent`, its registry version in `_meta`, and annotations (`readOnlyHint`, `destructiveHint: false`, `idempotentHint`, `openWorldHint: false`). Annotations are hints; the server enforces everything itself. MCP tool names are registry names, unchanged. `tools/list` returns exactly the registry filtered by product, role and scope. A golden snapshot of that list is committed.

### 6.1 Market Brief MCP (M4a)
| Tool | Input (enums only) | Output |
|---|---|---|
| `listLicensedNiches` | none | niches with an active licence and a released brief |
| `getLatestBrief` | `niche` | `BriefReleaseView` of the latest released version |
| `getBriefVersion` | `niche`, `version` | `BriefReleaseView` of that version |
| `getBriefSection` | `niche`, `version`, `section` (`main` \| `low_confidence` \| `source_mix` \| `method`) | one section |
There are no topic, region, date or free-text filters and no drill-down. Callers read only released, precomputed cells, which blocks differencing. A niche outside the licence, or one without a release, returns `UNKNOWN_ID`. Every result carries `BRIEF_LABEL` ("Describes discourse in public sources. Not a measure of capability. Not advice."), the release version, the source mix and the brief schema version, and the output schema makes them required. Internal excerpts, page text and refusal logs never appear.

### 6.2 Client MCP (M4b)
| Tool (WO-019 registry) | Scope | Returns |
|---|---|---|
| `getMoneyNumber` | client:read | `MetricView` (value null when withheld, with quality status) |
| `listMetrics` | client:read | metric IDs, versions and labels on this tenant's dashboard |
| `getMetricSeries` | client:read | `MetricView[]` with version breaks marked; row cap |
| `getMetricDefinition` (added to the registry in WO-025) | client:read | `id@version`, plain definition, formula, unit, effective dates |
| `getQualityStatus` | client:read | check codes and reasons (codes, not free text) |
| `listDecisionItems` | client:read | `DecisionView[]` for grades 2 to 5; grade 1 stays in the console |
| `explainDecision` | client:read | rule version, matched rule, input metric references |
| `searchVocabulary` | client:read | registered IDs for terms |
| `createOutboundDraft` | client:draft | `DraftView {drf_id, status, channel, content_sha256}`: one WO-012 draft with `created_by_kind='mcp_client'`, copy lint run, zero `safeFetch` calls, Founder approval required |
**Deferred:** `listPresenceFindings` (page-derived text; Partner-only later), reports, draft listing, usage summary, decision-action tools, resources, prompts, vector search, and any customer-personal-data scope (Q-40).

### 6.3 Ontology MCP (later, WO-038)
Step 1: versioned, hashed static JSON of the public modules (classes, properties, lifecycle schemes, units, metric definition schemas; no values). Step 2: a local stdio server with `lookupTerm`, `listClasses`, `getLifecycleScheme` and `validateExample` (64 KB and depth caps; errors never echo input; nothing stored). The platform never reads vocabulary back from it. A remote version is a later decision.

## 7. Prompt injection and untrusted output
Assume the receiving model obeys anything it reads, and that the client's assistant may have its own send tools. Controls:
1. **Drop-by-default view filter** (`packages/mcp-safety`) built from `columnClasses`. Only fields declared in a view schema with class `business_metric`, `aggregate`, `system` or `public_source` pass. Never returned: `client_customer_pi` (including `recipient_label`, draft bodies and counterparty references), `credential_ref`, tenant IDs, internal row IDs other than public prefixed IDs, or any unclassified field. A new column stays out until it is classified and added to a view.
2. **Structured output only:** `structuredContent` matching the view schema, plus a JSON text mirror. No server-written prose instructions in results.
3. **Untrusted text quarantined.** Any string not authored by our code (connector labels, staff-written summaries, brief outlet names) appears only in `untrusted_text` fields `{ text, origin: 'client_data' | 'public_source' | 'staff_authored' }`. Control, bidi and zero-width characters, HTML and Markdown links and images are stripped, whitespace is collapsed, and length is capped at 280 characters (ASSUMED).
4. **Labels on every result** in `_meta["hushline/labels"]`: evidence tags, quality statuses, data classes present, `untrusted_text_present`, tool version, metric definition versions, brief schema version.
5. **Pinned catalogue.** Tool and server descriptions are code constants, copy-linted, and hashed into `mcp-catalogue.lock.json`. CI fails on a change without a version bump, and the server refuses to start on a mismatch. Nothing is templated from data.
6. **Inputs are untrusted.** Strict schemas. A `tenant_id`, workspace or client argument fails `INVALID_INPUT` and writes `tenant_mismatch`: stricter than the portal, so the model never believes it switched clients. A tenant header is ignored and audited. IDs resolve only in the grant's tenant (`UNKNOWN_ID` otherwise, and a cross-tenant hit opens an incident). Draft text is copy-linted and PII-checked; suspected injection is flagged to the Founder, never silently rewritten.
7. **Blast radius:** a hijacked assistant can read its own tenant's minimised data and create drafts the Founder sees. Nothing else.

## 8. Thresholds: which applies where (kept distinct)
| Rule | Values | Applies to | Does not apply to |
|---|---|---|---|
| **WO-022 brief minimums** | a trend needs ≥ 3 items from ≥ 2 independent origins (Q-31) | Public-source discourse trends in the Market Brief and the Market Brief MCP (M4a). Exact item counts may be shown; they count public items, not people or tenants | Any cell computed from client tenant data |
| **Q-14 pooling thresholds** | ≥ 10 records per cell **and** ≥ 3 tenants per pooled cell (ASSUMED), plus complementary suppression, counts in bands (10-24, 25-49, 50+), values to 2 significant figures, and cells withheld when the tenant set changed by fewer than 3 since the last release (ASSUMED) | Any cell derived from more than one tenant's data: WO-023 aggregates, and any future brief section built from them. Contributors only with active `notation_aggregate_export` consent | Public-source trends; a tenant's own data in Client MCP |
| **WO-018 decision floors** | min-count floor 3 per metric (Q-24) | Decision items shown in Client MCP, unchanged | Brief and pooled cells |
In M4a and M4b no pooled client data exists, so the Market Brief MCP serves public-source cells only. A cell that combined both kinds would have to meet both rules; none is allowed before WO-023.

## 9. Metering, rate limits and entitlements
- Capabilities `mcp_brief` and `mcp_client` in `tier_policy`; entity `brief_licence`; tenant flag `mcp_client_enabled`. All are checked on every call; a downgrade, a licence end or a lapsed gate bites on the next call.
- Meters (added to the enum): `brief_mcp_calls`, `mcp_calls` (Client reads), and `agent_actions` (drafts, unchanged). Relative weights (ASSUMED, Q-5): read 1, series 2, brief 3, draft 10, times a versioned scale in `credit-rates.json`. Usage events store the tool version and credit-rate version. The idempotency key is grant ID plus JSON-RPC request ID, so a replay meters once. Rejected calls meter zero but count toward rate limits.
- Rate limits (ASSUMED, config), enforced in the shared `invokeTool` and `invokeBriefTool` path: per grant 60 calls per minute and 1,000 per day; per tenant 3,000 per day; drafts 10 per hour per tenant. Excess gets 429 with `Retry-After` and outcome `rate_limited`.
- **At the credit ceiling (Counsel ruling 7):** the call that reaches 100% finishes and returns its result with `_meta["hushline/usage"].ceiling_reached = true`. Every later MCP call, read or draft, returns the tool error `CEILING_REACHED` with a plain message saying the monthly allowance is used and the Founder has been told. Nothing is auto-purchased. A `usage_100` notification goes to the Founder (one per tenant per period). Calls resume when the Founder lifts the ceiling. The portal keeps working.

## 10. Versioning and deprecation
- `serverInfo.version` is semver per server.
- Tool schemas change additively within a version. A breaking change ships as a new tool (`getBriefVersion_v2`); the old tool is marked deprecated in `_meta` and its description, kept 90 days (ASSUMED), and announced on the Connected assistants page.
- Responses carry the tool version, the view or release schema version, metric definition versions and the consent wording version.
- A protocol revision is added to the supported list by ADR, and removed only after 90 days' notice.

## 11. Client setup notes (generic; no secrets)
1. In the portal, open **Connected assistants**, choose Market Brief or Client MCP (shown only when enabled), and copy the server URL.
2. In the assistant, add a custom MCP server or connector with that URL and choose OAuth sign-in.
3. Sign in with your passkey, read the acknowledgement, and choose scopes: read by default; drafts opt-in for Client MCP. Declare where your assistant vendor processes data.
4. The Founder approves the connection, and the page shows its status. Sign in again after a working day (§5.2).
5. To disconnect, revoke on the same page. The next call fails.
Vendor notes: **verify at build time**, because menus, plans and auth support change:
- **ChatGPT:** connector with URL and OAuth; write-capable tools may need developer mode. *Verify at build time.*
- **Claude:** custom connector with URL and OAuth. *Verify at build time.*
- **Grok:** remote MCP through the xAI API's tool configuration. It may expect a static bearer token, which this design does not issue. Not supported until reviewed (Q-45). *Verify at build time.*
WO-036 also produces an optional plugin bundle (manifest, `mcp.json` pointing at the URL by variable, one short usage skill, no secrets). It is not published to any marketplace without a request from the Chairman.

## 12. Privacy and DPA implications
- **Roles.** The client is controller and we are its processor. The client's assistant vendor is the client's own processor or a third party, **not our subprocessor**. Once data crosses the MCP boundary it leaves our control. GDPR Art. 28(3)(a) lets a processor act on documented instructions including transfers (VERIFIED by the privacy officer). The same reading under PIPEDA, Law 25 and US state law is UNVERIFIED (Q-42).
- **DPA clause (new):** disclosures to client-chosen assistants happen on the client's documented instruction (the `client_ai_connection` opt-in and each grant). Our duties stop at the MCP boundary. We log what was returned (field names and row counts, never values), and the client can view that log.
- **Consents:** `client_ai_connection` (tenant-level written opt-in, §2.2 item 4) is separate from `model_processing` (our own hosted processing, still off). Each grant also records the client app and the client-declared vendor region. A wording bump pauses Client MCP until re-accepted.
- **Disclosure:** `ARCHITECTURE.md` §13 gains the MCP and outside-AI section. The Quebec s.17 assessment for transfers outside Quebec falls on the enterprise sending the data. The consent screen prompts for it, and gate 2 requires our PIA.
- **Minimisation:** the §7.1 filter; no customer-personal-data scope in v1 (Q-40).
- **Market Brief MCP:** public-source aggregates, so no tenant data and no outside-AI exception. Standalone licences for non-tenants are deferred; they need licence terms, a controller analysis and source terms that allow redistribution (Q-46).
- **Rights requests and deletion** cover grants, consents and MCP audit metadata.

## 13. Audit and observability
- Every Client MCP call, refusals included, writes one `tool_invocation` row (`channel='mcp'`, with the same input hash the HTTP channel would produce) and one WO-005 audit event: `mcp.read`, `mcp.draft` or `mcp.denied`. The event records grant ID, client app, tool@version, scope, outcome, error code, row count, and `fields_returned` (WO-005 rejects keys containing "name"). Brief calls write the audit event and the usage event in control. They carry no tenant data, so there is no tenant `tool_invocation`. Never logged: tokens, the authorization header, argument text, result values.
- Grant lifecycle events: `mcp.grant.requested`, `approved`, `issued`, `refreshed`, `revoked`, `refresh_reuse`, `token_rejected` (reason: audience, expired, revoked, malformed), plus `mcp.flag.changed` and `mcp.gate.lapsed`.
- **Console MCP panel:** active grants per tenant, calls per tool, denials, `UNKNOWN_ID` rate per grant (a probing or invented-ID signal), 429s, ceiling hits. Alerts: a cross-tenant attempt opens an incident. An `UNKNOWN_ID` rate above 20% over 50 calls (ASSUMED), or any refresh reuse, sends the Founder a notification.
- **Portal:** the client owner sees each grant's call log (tool, time, outcome, row count, fields returned).

## 14. Launch criteria
**M4a, Market Brief MCP:**
1. WO-025 to WO-032 merged with complete reports, plus WO-036 part A and WO-037 part A; `pnpm verify` green.
2. Brief red-team pack passes: zero tenant data reachable (structural binding test), zero unlicensed-niche reads, zero excerpts, label on 100% of results, wrong-audience tokens rejected, filters rejected.
3. The Founder approves the Brief catalogue lock, and source terms are re-reviewed for licensee redistribution.
4. Readiness check: DCR off; tools-only capabilities; no vault, Dispatcher or fetch binding on MCP workers; catalogue lock matches; rate limits configured. The Chairman switches `mcp_brief_enabled` on.

**M4b, Client MCP**, all of M4a plus:
5. WO-033 to WO-035 merged; WO-036 part B and WO-037 part B pass: zero cross-tenant reads under concurrent load; zero sends, approvals or releases by MCP actors; zero `client_customer_pi` or canary values in outputs or audit rows; 0 of 200 invented IDs accepted; every injection fixture inert or one draft.
6. External penetration test of the OAuth and MCP surfaces done; findings fixed or accepted by the Chairman (Q-34).
7. Chairman's ruling recorded (Q-38); DPA clause, `client_ai_connection` wording and the §13 disclosure text approved by counsel; privacy policy updated.
8. A synthetic tenant connected end to end from at least two assistant vendors on staging.
9. Then, per tenant: the four §2.2 gates recorded, and the Founder switches `mcp_client_enabled` on.

## 15. Review reconciliation (summary; detail in `OPEN-QUESTIONS.md` §F)
Reviews used: MCP technologist, cybersecurity specialist, data privacy officer, data product manager, lead engineer (all five). Main calls:
- **Placement:** the lead engineer wanted Client MCP as a route on `workers/api` (no fourth tenant-bound worker) and Brief tools on the same endpoint. Counsel ruling: separate `workers/mcp-brief` (no tenant bindings, built first) and `workers/mcp`, both in the generator. Separation buys least-privilege bindings and keeps Brief structurally away from tenant data; the cost is one more generated binding set per onboarding deploy.
- **Order:** the Market Brief MCP goes first (technologist, cybersecurity, ruling 1).
- **Scopes:** names unified as `brief:read`, `client:read`, `client:draft`. Viewer grants are deferred.
- **Customer PI:** the privacy officer's opt-in `client.read.customer_pi` is deferred; no PI leaves in v1.
- **Resources and prompts:** none in v1 (lead engineer, technologist, cybersecurity); `getMetricDefinition` becomes a tool.
- **Brief inputs:** enums only, no filters (cybersecurity, privacy officer) over a filtered `list_trends`.
- **Tokens:** 10 minutes (strictest proposal); the refresh family mirrors the 8 h / 30 min session (ruling 4).
- **OAuth store:** control D1, not KV.
- **Ceiling:** ruling 7 behaviour.
- **Consent:** `client_ai_connection` rather than reusing `model_processing`.
- **Founder approval per grant:** adopted (product manager, cybersecurity).
