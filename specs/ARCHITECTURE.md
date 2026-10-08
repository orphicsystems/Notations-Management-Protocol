# Architecture: Hushline Management platform v1

Status: DRAFT for the Chairman's review, Oct 8 2026 (ET). Decisions here are binding on the coder unless an ADR changes them with the Chairman's approval. Section numbers are cited by work orders.

## 1. Goals and non-goals

**Goals (v1)**
1. Each client's data lives in physically separate stores (own D1 database, own Vectorize index, own R2 prefix encrypted with its own key). Isolation does not depend on a `WHERE tenant_id = ?` filter.
2. The client sees one money number they can trust at a glance: never stale-looking-fresh, never zero-filled, always with freshness and completeness beside it.
3. One decision queue, five deterministic levels, every item replayable from its stored inputs.
4. Nothing leaves the platform without the Founder's explicit approval. v1 has no send adapters.
5. Collection is limited to what the client authorizes (connectors), what the client owns (presence audit), and vetted public organisation-level sources (Market Brief).
6. Export on demand and clean deletion are first-class features.

**Non-goals (v1)**
- Automated sending of any message; write-back to client systems.
- Hosted model use on client data (needs a privacy impact assessment first).
- Cross-client benchmarks or pooling; the aggregate export to Notation Systems (v2).
- Billing or payment processing (v1 exports credit usage only).
- French interface (strings are externalised now; French added before the first Quebec client).

## 2. System context

```mermaid
flowchart LR
  subgraph People
    CO[Client owner]
    CV[Client viewer]
    OP[Operator - staff]
    FO[Founder - staff]
    AD[Admin - staff]
  end
  subgraph Platform["Hushline Management platform (Cloudflare)"]
    WEB[Client portal app.<brand-domain>]
    CON[Staff console console.<ops-domain> behind Cloudflare Access]
  end
  CS[(Client's own systems: CRM, payments, calendar, social analytics)]
  SITE[(Client's own website)]
  PUB[(Vetted public organisation-level sources)]
  NS[Notation Systems - aggregate receiver, v2]
  MAN[Manual send by a person, outside the platform]

  CO --> WEB
  CV --> WEB
  OP --> CON
  FO --> CON
  AD --> CON
  WEB -- read-only, client-authorized --> CS
  CON -- presence audit, verified domain, robots respected --> SITE
  CON -- Market Brief intake, collection gate --> PUB
  CON -. approved drafts released .-> MAN
  CON -. v2: opt-in aggregates only, Founder-approved .-> NS
```

## 3. Deployments and brands

- A **brand** is a deployment, not just a theme. Two deployments per environment:
  - `hushline` (Hushline Management): brokers, marketers, influencers, coaches.
  - `creator` (separate subscription-creator brand, name and domain pending): business numbers only, no pooling ever, Market Brief off.
- Each deployment has its own Workers, control-plane D1, audit D1, tenant D1 databases, R2 buckets, Vectorize indexes, Queues, secrets and domain. Same code, selected by the build-time constant `BRAND` (`hushline` | `creator`) and the wrangler environment.
- A user, tenant or object never spans brands. Staff use one console per deployment.
- Brand-specific behaviour (theme, copy set, domain, data policy profile) comes from `packages/schema/brands/<brand>.json`, never from scattered conditionals.

## 4. Components

```mermaid
flowchart TB
  subgraph Apps
    AW[apps/web - client portal React]
    AC[apps/console - staff console React]
  end
  subgraph Workers
    WA[workers/api - client API + serves apps/web]
    WC[workers/console - staff API + serves apps/console]
    WJ[workers/jobs - queue consumers, cron, Durable Objects]
    WB[workers/brief - Market Brief stages, hushline only]
    WMB[workers/mcp-brief - Market Brief MCP, M4a, no tenant bindings]
    WM[workers/mcp - Client MCP, M4b, gated]
  end
  subgraph Packages
    TDB[packages/tenant-db - ONLY storage access]
    SCH[packages/schema - types, vocab, metric registry, brief schema]
    AUTH[packages/auth]
    AUD[packages/audit]
    VLT[packages/vault]
    NET[packages/net - safeFetch]
    CG[packages/collection-gate]
    CONN[packages/connectors]
    MET[packages/metrics]
    QG[packages/quality]
    DEC[packages/decisions]
    TOOLS[packages/tools]
    APR[packages/approvals]
    LINT[packages/copy-lint]
    USE[packages/usage]
    PRES[packages/presence]
    REP[packages/reports]
    EXP[packages/lifecycle - export and deletion]
    BRF[packages/brief]
    MG[packages/model-gateway - off in v1]
  end
  subgraph Storage["Cloudflare storage (per deployment)"]
    CTRL[(D1 control)]
    AUDDB[(D1 audit)]
    TD[(D1 per tenant)]
    BRD[(D1 brief)]
    R2T[(R2 tenant bucket t/<id>/)]
    R2A[(R2 audit anchors)]
    R2B[(R2 brief releases)]
    VEC[(Vectorize per tenant)]
    Q[[Queues + DLQ]]
    DO[[Durable Objects: AuditChain, SyncLock, Dispatcher]]
  end
  AW --> WA
  AC --> WC
  WA --> TDB
  WC --> TDB
  WJ --> TDB
  WB --> TDB
  WMB --> TDB
  WM --> TDB
  TDB --> CTRL & AUDDB & TD & BRD & R2T & R2A & R2B & VEC & Q & DO
```

| Component | Responsibility | Notes |
|---|---|---|
| `workers/api` | Client routes under `/api/*`; serves `apps/web` static assets | Client auth (passkeys); no tenant IDs in routes |
| `workers/console` | Staff routes under `/staff/*`; serves `apps/console` | Every request must carry a valid Cloudflare Access JWT plus a platform staff session |
| `workers/jobs` | Queue consumer, Cron Triggers, Durable Object classes | Re-resolves tenant from the control-plane `job` row |
| `workers/brief` | Market Brief stage consumers (intake, extract, score, assemble) | **Has no tenant D1, tenant R2 or tenant Vectorize bindings at all.** Structural guarantee that the public pipeline cannot read client data |
| `workers/mcp-brief` (M4) | Market Brief MCP resource server (`MCP.md`) | **No tenant bindings**; control, audit and brief D1 (read-only) only; no vault, Dispatcher or `safeFetch` purpose |
| `workers/mcp` (M4) | Client MCP resource server, thin adapter over `packages/tools` | Tenant D1 bindings generated like `api`; no vault, Dispatcher, tenant R2, Vectorize or `safeFetch` purpose; per-tenant flag `mcp_client_enabled` off by default |
| `packages/tenant-db` | The only module that touches bindings. `tenantStore(ctx)`, `controlStore(ctx)`, `auditStore`, `briefStore` | CI fails if any other path references `env.*` storage bindings |
| `packages/schema` | Zod schemas, enums, vocabularies, metric registry JSON (`packages/schema/metrics/*.json`), brand profiles, brief schema | Single source of truth for types |
| `packages/net` | `safeFetch(purpose, url, init)` with per-purpose allowlists, SSRF guard, timeouts, Retry-After handling | Raw `fetch` is a lint error elsewhere |
| `packages/collection-gate` | robots.txt (RFC 9309), allowlist, challenge/login/paywall detection, PII stripping, refusal logging | Used by presence audit and Market Brief |
| `packages/model-gateway` | The single function that wraps any model call | Mode `off` in v1; throws without PIA approval and allowlisted region |

## 5. Tenant isolation model

### 5.1 Physical separation

| Store | Per tenant | How it is chosen |
|---|---|---|
| D1 | One database `<brand>-t-<tenantKey>-<env>` | Binding generated from the tenant registry at deploy time |
| Vectorize | One index `<brand>-t-<tenantKey>-<env>` (created only when a feature needs it; v1 none) | Binding generated likewise |
| R2 | Prefix `t/<tenant_id>/` in the deployment's tenant bucket (EU tenants: the EU-jurisdiction bucket); every object encrypted with the tenant data key | Key built only by `tenant-db` |
| Durable Objects | Object names `<tenant_id>:<purpose>[:<connector_id>]` | Named only by `tenant-db` |
| Control plane | Shared D1 per deployment; holds no client-customer or fan data, ever | Rows carry `tenant_id`; this is metadata, not client data |

`tenantKey` is an opaque short key derived from the tenant ULID. **No client or business names appear in resource names, configs or the repo.**

### 5.2 Static bindings and onboarding

D1 and Vectorize bindings are static per Worker script. Onboarding a tenant is therefore a **reviewed deploy**:
1. Admin runs `infra/scripts/provision-tenant.ts` (creates D1, optional Vectorize index, wrapped data key, registry row, residency settings). Script prints the wrangler commands it runs; the Chairman or admin runs it, never the coder.
2. `infra/scripts/gen-wrangler.ts` regenerates `wrangler.generated.jsonc` for `api`, `console`, `jobs` and `mcp` (all with tenant bindings) and for `mcp-brief` (control, audit and brief bindings only, **no tenant bindings**; M4) from the registry file `infra/tenants/<brand>.<env>.json` (opaque keys and resource IDs only).
3. Migrations run for the new database; deploy goes out with the new binding.
A Worker supports roughly 5,000 D1 bindings, far above planned capacity. If that ceiling or redeploy cost ever bites, the alternative (runtime database selection) needs an ADR (see `OPEN-QUESTIONS.md` Q-10). **There is no shared-table fallback "for now".**

### 5.3 Where the tenant comes from

| Caller | Source of `tenant_id` |
|---|---|
| Client request | Server-side session row (`session.active_tenant_id`), set at login from a verified membership; switching tenant is `POST /api/session/tenant` with a membership check, audited |
| Staff request | Server-side staff session `active_tenant_id`, set by `POST /staff/session/tenant` after checking the role (Founder, admin with break-glass) or operator assignment, audited |
| Queue consumer | Message carries only `job_id`; consumer reads the control-plane `job` row to get `tenant_id`, checks the tenant status, then builds the context |
| Cron | Iterates the control-plane registry; enqueues jobs per tenant |
| MCP request (M4) | The `mcp_grant` row referenced by the verified bearer token (audience-checked), fixed at OAuth consent by a client_owner with step-up; `contextFromMcpGrant` re-checks grant status, membership, tenant status, capability, flags and consents on every call. Market Brief MCP uses `briefContextFromGrant`, which opens no tenant store. See `MCP.md` §3, §5 |

Routes never contain a tenant ID. If a request carries `tenant_id` (path, query, body or header) that differs from the session tenant, the handler ignores it, answers from the session tenant, and writes `tenant_mismatch` to the audit log. Resources from another tenant return 404. MCP tool arguments never carry a tenant: a tenant, workspace or client argument fails `INVALID_INPUT` and writes `tenant_mismatch`; IDs from another tenant return `UNKNOWN_ID` (`MCP.md` §7.6).

### 5.4 Residency

Tenant field `residency`: `ca` | `us` | `eu`.
- `ca` and `us`: D1 created with location hint `enam`, D1 read replication off; R2 standard bucket. **Cloudflare has no Canadian location option**: the client is shown and signs a data-location disclosure before any real data is loaded (section 13).
- `eu`: D1 and R2 created with `jurisdiction=eu` (only settable at creation). Supported by the provisioning script but disabled by flag `allow_eu_tenants=false` until counsel signs off (Q-11).
- Vectorize has no documented jurisdiction; disclosed as global. Workers execute on the global edge.

## 6. Data flows

### 6.1 Client connector ingest (CSV first, then OAuth)

```mermaid
sequenceDiagram
  participant C as Client owner (portal)
  participant API as workers/api
  participant T as tenant-db
  participant Q as Queue
  participant J as workers/jobs
  C->>API: upload CSV (mapping chosen) or OAuth sync scheduled
  API->>API: header check: prohibited field -> reject; creator per-fan -> reject + incident
  API->>API: project to allowlisted fields only (everything else dropped before first write)
  API->>T: put projected raw object R2 t/<id>/raw/sha256/<hash> (encrypted)
  API->>T: insert ingest_batch + control job row
  API->>Q: {job_id}
  Q->>J: {job_id}
  J->>T: read job row -> tenant_id -> tenantStore
  J->>J: parse, field allowlist, prohibited-key check, schema check
  J->>T: upsert source_record versions (hash no-op if unchanged), quarantine failures
  J->>T: write sync_run (expected vs received, sources reporting)
  J->>Q: enqueue metrics compute job
```

Rules: the stored "raw" is the allowlist-projected input, never the original upload; raw is never overwritten (content-addressed); normalised fields are written in parallel and never replace the raw; upsert key is `(source_system, source_record_id)`; `origin_id` links records that describe the same real-world event (one payment seen in CRM and processor counts once); a cursor is saved only after its batch commits; a 401 from the provider stops the sync, purges cached tokens and marks the connector `disconnected`.

### 6.2 Metrics compute, quality gate, money number

```mermaid
flowchart LR
  SR[source_record versions] --> MC[compute metric_value per metric_def id@version]
  RUN[sync_run: freshness + coverage] --> QG
  MC --> QG[quality gate checks]
  QG -->|OK| PUB[metric_value status OK, evidence OBSERVED or VERIFIED]
  QG -->|STALE| ST[value shown greyed, as-of time]
  QG -->|INCOMPLETE / SCHEMA_FAIL / SOURCE_CONFLICT / NO_DATA| WH[value withheld, reason + last good date]
  PUB --> ENV[metric envelope API]
  ST --> ENV
  WH --> ENV
  ENV --> MN[money number tile + freshness + completeness]
```

- Every metric is served as an **envelope**, never a bare number (`DATA-MODEL.md` `MetricEnvelope`).
- Completeness = min(sources reporting ÷ sources expected, records received ÷ records expected). Default INCOMPLETE threshold 0.95 (ASSUMED).
- Freshness: STALE when `now − last_sync_at > max_age` (default 2 × refresh cadence).
- Precedence when several checks fail: SCHEMA_FAIL > NO_DATA > INCOMPLETE > SOURCE_CONFLICT > STALE.
- No zero-fill, no interpolation, no silent cache fallback. Empty response is NO_DATA, never 0.
- Money number: one per tenant, one currency; records in other currencies are excluded and lower record coverage.

### 6.3 Decision queue

Published envelopes plus metric thresholds feed `packages/decisions`, which creates or updates `decision_item` rows only when **both** a value threshold and a change-versus-baseline threshold are crossed on enough data. Grade (1-5) is deterministic, stored with its inputs, and recomputed when inputs change (rules in `DATA-MODEL.md` §4.10 and WO-018). At most 5 items at grades 4-5 are visible (configurable). The client may act on any item in their own business; the Founder gets a console notification for every grade-5 item. Anything the platform would execute or send becomes an outbound draft (6.5).

### 6.4 Market Brief pipeline (M3; hushline deployment only)

```mermaid
flowchart LR
  SRC[brief_source allowlist, terms logged] --> G{collection gate}
  G -- robots disallow / login / paywall / CAPTCHA / off-list --> REF[refusal logged, stop]
  G -- allowed --> I[1 intake: fetch feed or page]
  I --> N[2 normalise: UTC published_at + retrieved_at, language, canonical URL, PII strip]
  N --> X[3 translate: OFF in v1, non-English held]
  X --> E[4 extract to fixed schema, deterministic rules, entities locked]
  E --> S[score: origin collapse, excerpt check -> VERIFIED, corroboration, recency, tier]
  S --> A[aggregate: topic, outlet, region; minimum counts; source mix]
  A --> D[5 templated draft brief]
  D --> H[human sample review logged]
  H --> AP[approval gate: Founder]
  AP --> R[append-only release in R2 + visible to entitled tenants in portal]
```

Each stage is a queue consumer in `workers/brief`. Items failing the fixed schema go to quarantine. Every release carries the label "Describes discourse in public sources. Not a measure of capability. Not advice." and a source-mix statement.

### 6.5 Approval gate and outbound queue

```mermaid
sequenceDiagram
  participant A as Author (operator, client, agent tool)
  participant API as API
  participant L as copy-lint
  participant F as Founder (console, step-up)
  participant D as Dispatcher (Durable Object)
  participant P as Person sending manually
  A->>API: create outbound_draft (status draft)
  API->>L: lint body + subject
  L-->>API: pass or findings (fail blocks submission)
  A->>API: submit -> approval_request (content_hash)
  F->>API: approve (step-up <= 5 min)
  API->>API: record approval (founder user id, step-up time, content_hash)
  F->>D: release
  D->>D: re-hash draft; compare with approval; check not expired/superseded
  D-->>F: released_manual: copy text shown once release is recorded
  F->>P: person sends outside the platform, then marks "sent manually"
```

- Only the Dispatcher can move a draft to `released_manual`. It refuses (and audits) when there is no approval, the approver is not a Founder, step-up is stale, the hash differs, or the approval is expired or superseded.
- v1 Dispatcher has **no channel adapters**. Messaging integrations (WhatsApp Business, Telegram, email) are v2 and plug into the Dispatcher only.
- Standing permissions (Founder-created, bound to a template version hash, variable schema, recipient scope, daily cap, expiry) exist in the data model and checks, but are **disabled** by flag until the Chairman grants one.
- The same gate covers `review_report`, `brief_release`, `data_export`, `tenant_deletion`, `connector_write_scope` and (v2) `aggregate_export`.

### 6.6 Presence audit (client's own site)

Client verifies domain ownership (DNS TXT `hushline-verify=<token>` read via DNS-over-HTTPS, or `/.well-known/hushline-verify.txt`). The crawler (in `workers/jobs`) fetches robots.txt first: disallow is a hard stop; 5xx or unreachable robots.txt means full disallow; 4xx means no restrictions (RFC 9309). Homepage plus one level, same host, at most 25 pages (ASSUMED), one request per second or the crawl-delay, identified user agent, GET only, no JavaScript, no forms, stops on login, CAPTCHA or challenge pages. Stores findings and feature counts, not page text.

### 6.7 Export and deletion

- Export: client owner requests (step-up) → approval request → Founder approves → job builds ZIP (JSON Lines and CSV per table including all versions, decrypted R2 files, `schema.sql`, metric definitions used, `manifest.json` with SHA-256 per file) → download link bound to the tenant session, valid 15 minutes, re-issuable while the ZIP is retained (7 days, ASSUMED). Manifest hash written to audit.
- Deletion: request (client owner) → Founder approves → admin executes: tenant status `deleting` (blocks reads) → revoke connector tokens at the provider and purge them → destroy tenant data key → delete R2 prefix (every object), Vectorize index, Durable Object storage, pending queue jobs, then D1 database and bindings (via script + redeploy) → `deletion_receipt` stating counts and the date D1 Time Travel copies age out (deletion time + 30 days). Any restore from backup must replay deletions first.

### 6.8 Aggregate opt-in export to Notation Systems (v2)

Only for tenants with an active `notation_aggregate_export` consent; never for creator-brand tenants (API refuses the consent). Aggregates computed inside each tenant; output fields niche, metric, period, value, count; cells under 10 records suppressed; pooled cells under 3 tenants suppressed (both ASSUMED); no tenant, row or pseudonymous IDs leave. Founder approval per release. Written to a separate aggregates D1 and a release bucket.

## 7. Environments

| Environment | Data | Where | Deploy |
|---|---|---|---|
| local | Synthetic JSON fixtures only; two synthetic tenants `ten_demo_a`, `ten_demo_b` | `wrangler dev` / Miniflare; `.dev.vars` generated locally | Developer |
| staging | Synthetic only. **Never real client data** | Separate Cloudflare resources suffixed `-staging`; own Access app | CI on merge to `main`, after the Chairman sets the deploy token as a GitHub secret |
| production | Real client data, after launch blockers and disclosure | Resources suffixed `-production`; location hint `enam` | Manual `workflow_dispatch` with GitHub environment protection (named reviewer) |

Local Vectorize is not simulated by wrangler; tests use the in-memory `VectorStore` implementation behind the same interface.

## 8. Scheduling and jobs

- Cron Triggers (keep to three): hourly `0 * * * *` (connector syncs due, metric recompute), daily `15 9 * * *` UTC (quality summary, retention sweep, audit anchor, usage rollup), weekly `30 10 * * 1` UTC (Market Brief intake).
- One queue per deployment for jobs plus a dead-letter queue; the brief has one queue per stage.
- Message body: `{ job_id }` only. Job kinds and payloads live in the control-plane `job` row.
- Retries: exponential backoff with full jitter, 5 attempts, honour `Retry-After`; exhausted jobs go to the DLQ and appear in the console; the related indicator shows INCOMPLETE.
- Per-provider token bucket below the provider's published limit; per-tenant concurrency cap (default 2) and round-robin dequeue so one tenant cannot starve another.
- `SyncLock` Durable Object: one sync per connector at a time.
- Idempotency keys: connector sync `tenant + connector + cursor window`; brief intake `source URL + content hash`; usage events `tenant + meter + source event id`.

## 9. Repo layout

```
apps/
  web/                      Client portal (React + Vite)
  console/                  Staff console (React + Vite)
workers/
  api/                      Client API; serves apps/web assets
  console/                  Staff API; serves apps/console assets
  jobs/                     Queue consumers, crons, Durable Objects (AuditChain, SyncLock, Dispatcher)
  brief/                    Market Brief stage consumers (no tenant bindings)
  mcp-brief/                Market Brief MCP (M4a; no tenant bindings)
  mcp/                      Client MCP (M4b; gated per tenant)
packages/
  schema/                   Zod schemas, enums, vocabularies, metrics/*.json, brands/*.json, brief schema
  tenant-db/                Sole storage access: tenantStore, controlStore, auditStore, briefStore
  core/                     ids, errors, time, money, result, logger with redaction
  auth/                     Access JWT, passkeys, TOTP fallback, sessions, CSRF, step-up, RBAC
  audit/                    audit events, chain verification, incident register
  vault/                    envelope encryption, token storage
  net/                      safeFetch, egress policy, SSRF guard
  collection-gate/          robots, allowlist, challenge detection, PII strip
  connectors/               framework, csv, oauth (stub provider)
  metrics/                  registry loader, compute engine
  quality/                  checks, envelope builder
  decisions/                admission rules, grading, digest and letter drafts
  tools/                    typed agent tool layer (resolve/contextualize/annotate); brief/ tool registry (M4)
  mcp-core/                 MCP protocol adapter, toMcpTool, catalogue lock (M4)
  mcp-auth/                 OAuth authorization server logic, bearer verify, scopes, gates (M4)
  mcp-safety/               drop-by-default views, untrusted_text, labels (M4)
  model-gateway/            single model-call wrapper (off in v1)
  approvals/                approval requests, outbound drafts, dispatcher logic, standing permissions
  copy-lint/                banned words and claims linter
  usage/                    meters, credit rates, tier_policy, alerts, delivery hours
  presence/                 domain verification, crawler, checks
  reports/                  review report builder and renderer
  lifecycle/                export, deletion, retention sweeps, rights requests
  brief/                    Market Brief stages and scoring
  ui/                       shared React components and copy catalog (copy/en.ts)
  test-utils/               synthetic fixtures (JSON), canary helpers, fake providers
infra/
  migrations/control/       forward-only SQL
  migrations/tenant/
  migrations/audit/
  migrations/brief/
  migrations/agg/           (v2, WO-023)
  scripts/                  provision-tenant, gen-wrangler, migrate, destroy-tenant, seed-local, dev-secrets
  tenants/                  <brand>.<env>.json registries (opaque keys only; production file kept outside the repo, see Q-10)
  wrangler/                 base configs per worker
docs/
  adr/                      ADR-0001 ...
  runbooks/                 deploy, rotate secrets, provision tenant, restore, incident, deletion
  data-location.md          disclosure source text (counsel review)
  assumptions.md            every ASSUMED value and where it lives
  metric-definitions.md     generated from the registry
integrations/plugin/        optional assistant plugin bundle, unpublished (M4, WO-036)
specs/                      this package
tests/                      cross-cutting suites: isolation, outbound, secrets, copy, migrations
```

## 10. CI (GitHub Actions)

Workflow `ci.yml` on every pull request and push to `main`:
1. `pnpm install --frozen-lockfile`
2. `pnpm typecheck`
3. `pnpm lint` (includes rules: no raw `fetch` outside `packages/net`; no `console.log` in workers; no storage binding access outside `packages/tenant-db`, also checked by `scripts/check-binding-access.ts`)
4. `pnpm test` (unit plus Worker integration via `@cloudflare/vitest-pool-workers`)
5. `pnpm test:isolation` (cross-tenant canary suite, 1,000 calls)
6. `pnpm migrations:check` (apply all migrations to fresh local D1s; apply twice over 25 synthetic tenant DBs; checksum verification)
7. `pnpm copylint` (UI copy catalog, templates, generated sample drafts)
8. `pnpm metrics:check` (registry JSON Schema validation; published-version hash lock)
9. Secret scan: the `gitleaks` CLI binary (not the GitHub Action, which needs a licence for organisations) over the diff and full history
10. `pnpm licenses:check` (deny GPL, AGPL, SSPL in production dependencies)
11. `pnpm secrets:residue` (after tests: scan local D1, R2 mock, logs and queue captures for the seeded synthetic secrets)

`deploy-staging.yml` (merge to `main`) and `deploy-production.yml` (manual, protected environment) exist from WO-016 but do nothing until the Chairman adds the Cloudflare token as a repository secret. Branch protection on `main`: CI required, one human review.

## 11. Observability

- Structured JSON logs via `packages/core/logger` with a redaction allowlist: `request_id`, `route`, `tenant_key` (opaque), `job_id`, `status`, `duration_ms`, error code. Request and response bodies are never logged. Workers Logs retention kept at the platform default (7 days on Workers Paid).
- Health: `GET /health` (no data) on each worker; console "System health" page shows last cron runs, queue depth, DLQ items, sync failures, quality gate failures, migration versions per tenant, audit chain verification result.
- Alerts are console notifications only (no outbound in v1).
- No third-party error trackers or analytics in v1 (each would be a new subprocessor).

## 12. Security model and roles

### 12.1 Authentication
- **Staff** (operator, Founder, admin): Cloudflare Access in front of `console.<ops-domain>` with passkeys or hardware keys; the console worker verifies the `Cf-Access-Jwt-Assertion` JWT (`jose`, team JWKS, audience) on every request **and** maintains its own staff session for roles and step-up.
- **Clients**: app-level auth (not Access, to avoid per-seat Access charges). Passkey (WebAuthn) primary; TOTP fallback. Accounts are created from single-use invite codes issued in the console and handed over by the Founder outside the platform. **No system email in v1** (no magic links); see Q-9.
- Sessions server-side in control-plane D1; cookie `__Host-hl_session`, `HttpOnly; Secure; SameSite=Strict; Path=/`; 8 h absolute, 30 min idle; CSRF double-submit token; step-up (fresh passkey assertion) within 5 minutes for approvals, exports, deletion, connector scope changes, role changes.

### 12.2 Roles and permissions (deny by default)

| Action | client_viewer | client_owner | operator | founder | admin |
|---|---|---|---|---|---|
| Read own tenant dashboard, queue, reports, briefs | own | own | assigned | all | break-glass only |
| Act on a decision item (mark acted, dismiss, note) | – | own | assigned (records "on behalf", visible to client) | all | – |
| Connect, reconnect, revoke a connector | – | own | – | yes | – |
| Upload CSV, edit mappings | – | own | assigned | yes | – |
| Edit money-number target, dashboard config | – | own | assigned | yes | – |
| Draft outbound | – | own | assigned | yes | – |
| **Approve** outbound, report, brief, export, deletion | – | – | – | **yes (step-up)** | – |
| Release approved draft (Dispatcher) | – | – | – | yes | – |
| Request export / deletion | – | own (step-up) | – | yes | – |
| Execute deletion | – | – | – | – | yes, after Founder approval |
| Grant or withdraw consents | – | own | – | – (never on the client's behalf) | – |
| Connect an AI assistant over MCP (create a grant) (M4) | – | own (step-up) | – | **approves each grant (step-up)**; revokes any | – |
| Switch Client MCP on for a tenant (`mcp_client_enabled`) (M4) | – | – | – | yes (step-up; only when all `MCP.md` §2.2 gates are recorded) | – |
| Run presence audit | – | request | assigned | yes | – |
| Invite client users | – | own (viewer invites) | – | yes | – |
| Provision tenant, rotate secrets, run migrations | – | – | – | approve | executes |
| Read audit | – | own tenant | assigned | all | all |
| Break-glass read of tenant data | – | – | – | approves | 1 hour, audited, Founder notified |

One person may hold several staff roles; approval checks look for the `founder` role on the acting user.

### 12.3 Keys and secrets
- Workers secrets per environment: `VAULT_KEK_V<n>` (master key), `SESSION_HMAC_KEY`, `CSRF_KEY`, `ACCESS_AUD`, `ACCESS_TEAM_DOMAIN`, OAuth client secrets per provider. Never in repo, D1, R2, logs, prompts or browser bundles.
- Per-tenant data key (DEK) generated at provisioning, stored wrapped in control plane; used for connector tokens and R2 objects. Destroying it makes residual ciphertext unreadable.
- Rotation runbook: new KEK version, rewrap all DEKs, retire the old version.

### 12.4 Egress policy
`safeFetch` purposes and allowlists: `connector:<provider>` (provider API and token hosts from the connector manifest), `presence:<tenant>` (the verified domain only), `dns` (DNS-over-HTTPS resolver), `brief:<source_id>` (allowlisted source hosts). A denylist test asserts that known messaging and email-sending hosts are unreachable in v1. The MCP workers (M4) have **no** `safeFetch` purpose at all, and MCP tokens are never passed through to any service.

## 13. Data-location disclosure (required)

Before any real data is loaded for a tenant, the client owner must view and accept the data-location disclosure (consent purpose `data_location_disclosure`, wording version and hash recorded). Required content (final text by counsel; source in `docs/data-location.md`):
- the platform runs on Cloudflare (a US company) on a global network; requests may be processed in any Cloudflare location;
- stored data is placed in Eastern North America on a best-effort basis; **no Canadian storage location is available**;
- data may be accessible to courts, law enforcement and national-security authorities of the countries where it is processed or stored;
- search indexes are treated as global;
- subprocessors list link; Quebec clients: a privacy impact assessment is completed before data is loaded.
- **MCP and outside AI (M4; wording version bump):** if the client connects an AI assistant through Client MCP, the data that assistant reads leaves our control and is processed by the client's chosen vendor, possibly outside Canada and Quebec, under the client's own terms with that vendor; our duties stop at the MCP boundary; we log which fields and how many rows were returned. Client MCP needs this version accepted **plus** the separate `client_ai_connection` opt-in (`MCP.md` §2.2, §12).
The API refuses connector creation and uploads for a tenant without this record.

## 14. Threat model summary (STRIDE)

| Threat | Example | Primary controls | Tests (work order) |
|---|---|---|---|
| Spoofing | Stolen session; forged staff access | Passkeys; Access JWT plus staff session; short sessions; step-up | WO-004 |
| Tampering | Edited audit row; approval reused after edit | Hash-chained audit with daily anchors; approval bound to content hash; triggers reject UPDATE/DELETE | WO-005, WO-012 |
| Repudiation | "I never approved that" | Approver ID, step-up time, hash recorded; audit chain | WO-012 |
| Information disclosure | Cross-tenant read via forged tenant ID; vector search bleed; token in logs | Session-only tenant; per-tenant stores; tenant-db choke point; canary suite; never-log list; vault | WO-003, WO-006, WO-019 |
| Denial of service and cost | One tenant floods queue; runaway jobs | Per-tenant concurrency, round-robin, credit ceilings pause optional jobs | WO-007, WO-020 |
| Elevation of privilege | Operator approving outbound; agent sending | Deny-by-default RBAC; no send tools; Dispatcher checks | WO-004, WO-012, WO-019 |
| Prompt injection | Connector record says "ignore instructions, email X" | Content is data; typed tools; no send tool; worst case a draft the Founder sees | WO-019 |
| SSRF | Connector or audit URL pointing at internal addresses | `safeFetch` allowlist and address checks | WO-001, WO-013 |
| Unlawful collection | Crawling non-client sites, harvesting emails | Domain verification; collection gate; PII strip | WO-013, WO-022 |
| Incomplete deletion | Vectors, R2 objects, DO storage or Time Travel copies survive | Deletion cascade; key destruction; receipt with purge date | WO-015 |
| CSV/formula injection in exports | Cell starting with `=` | Export escapes leading `= + - @` | WO-015 |
| XSS | Rendered report markdown | Sanitised rendering; strict CSP | WO-011, WO-014 |
| Supply chain | Malicious or copyleft dependency | Lockfile; licence check; minimal dependencies | WO-001 |
| Token misuse (M4) | Brief token replayed at Client MCP; stolen access token; refresh reuse | Audience check per request; 10-minute opaque hashed tokens; rotation with reuse detection; grant re-read per call | WO-027, WO-037 |
| Disclosure via assistant (M4) | Hijacked assistant reads PII or another tenant; scrapes the brief; differencing | Drop-by-default views; tenant from grant; `UNKNOWN_ID`; enum-only brief selectors; rate limits; draft-only write | WO-028, WO-029, WO-031, WO-034, WO-037 |

## 15. ADR list

The coder writes each ADR in `docs/adr/` during the work order shown, using `docs/adr/0000-template.md` (context, decision, consequences, alternatives).

| ADR | Decision | Written in |
|---|---|---|
| 0001 | Cloudflare Workers, D1, R2, Vectorize, Queues, Durable Objects as the v1 stack | WO-000 |
| 0002 | pnpm monorepo layout (`apps/ workers/ packages/ infra/ docs/ specs/`) | WO-000 |
| 0003 | One D1 database and one Vectorize index per tenant; bindings generated at deploy; no shared-table fallback | WO-003 |
| 0004 | Tenant ID only from the server-side session or job row; 404 for cross-tenant | WO-003 |
| 0005 | `packages/tenant-db` as the sole storage access module, enforced in CI | WO-003 |
| 0006 | Brand = separate deployment (hushline, creator) | WO-003 |
| 0007 | Staff via Cloudflare Access plus staff session; clients via passkeys and invite codes; no system email in v1 | WO-004 |
| 0008 | Hash-chained audit log in a separate D1 via a per-tenant Durable Object, daily anchors in R2 | WO-005 |
| 0009 | Envelope encryption: per-tenant DEK wrapped by a versioned KEK | WO-006 |
| 0010 | Raw data content-addressed in R2; normalised fields parallel, never overwriting | WO-007 |
| 0011 | Field allowlists and data-class tags; prohibited classes never stored | WO-007 |
| 0012 | Versioned metric definitions as JSON in `packages/schema/metrics/`; immutable once published | WO-008 |
| 0013 | Metric envelope and quality status precedence; no zero-fill | WO-010 |
| 0014 | Approval gate with Dispatcher Durable Object; no send adapters in v1 | WO-012 |
| 0015 | Five-level deterministic decision grades | WO-018 |
| 0016 | Typed agent tools with resolve/contextualize/annotate; model mode off by default | WO-019 |
| 0017 | Credits as the only usage currency; `tier_policy` as config | WO-020 |
| 0018 | Collection gate as code (RFC 9309, no bypass) | WO-013 |
| 0019 | Market Brief worker has no tenant bindings; deterministic extraction in v1 | WO-022 |
| 0020 | Export format (ZIP of JSON Lines and CSV with manifest) and deletion cascade | WO-015 |
| 0021 | Shared tool limiter in `invokeTool`; tool channels and outcomes | WO-025 |
| 0022 | MCP transport (stateless Streamable HTTP), SDK, protocol revisions, separate `mcp` and `mcp-brief` workers | WO-026 |
| 0023 | MCP authorization: our OAuth 2.1 server in control D1 (no KV), audience-bound opaque tokens, lifetimes mirroring sessions | WO-027 |
| 0024 | MCP output safety: drop-by-default views, `untrusted_text`, labels, catalogue lock | WO-028 |
| 0025 | Client MCP gates and the single outside-AI exception | WO-033 |
| 0026 | Ontology publication (static hashed JSON, then stdio) | WO-038 |
