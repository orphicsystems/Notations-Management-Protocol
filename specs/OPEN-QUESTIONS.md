# Open questions

Status: DRAFT, Oct 8 2026 (ET); MCP phase questions Q-38 to Q-48 and reconciliation in section F. Each question names the default this package uses until someone decides, who decides, and which milestone it blocks. Defaults marked ASSUMED are configurable values in code, listed in `docs/assumptions.md`, and need the Chairman's sign-off.

## A. Decisions for the Chairman

| ID | Question | Default in this package | Options | Decides | Blocks |
|---|---|---|---|---|---|
| Q-1 | **Billing entity and payment processor.** Which entity contracts and invoices (Hushline under Notation Systems; creator brand structure)? | No billing integration in v1; the platform exports credit usage only | Separate corporation per brand; holding company invoices; processor choice | Chairman with counsel | M2 (invoicing), not the build |
| Q-2 | **Client messaging channel** for Hushline clients | Portal messages plus manual release of approved drafts; no adapters | WhatsApp Business (currently Notation Systems), Telegram (commercial side), business email, portal only | Chairman | v2 sending (WO-024) |
| Q-3 | **Hosted model policy.** May any hosted model process public or aggregated Market Brief data? Which region and vendor? When will a Quebec Law 25 s.17 privacy impact assessment be done for client data? | Model mode `off`; gateway refuses all calls; Brief extraction is deterministic | Off; local model only; hosted for public/aggregate data behind flag; hosted on client data after PIA | Chairman with privacy officer | v2 model features. **MCP update (Oct 8 2026, Counsel ruling):** our own model mode stays `off`. Client MCP is the single exception to the bar on client data reaching outside AI services, only for tenants that clear the `MCP.md` §2.2 gates. See Q-38 and conflict F-1 |
| Q-4 | **Connectors to prioritize per segment** (first real OAuth provider) | Fake provider only; CSV for everything else | Coaches: booking/calendar and payments; real estate: CRM and transaction tools; mortgage/insurance: file trackers; marketers: ad-platform reporting and invoicing; influencers: social analytics and invoicing; creators: payout reports by CSV | Chairman with members | M2 |
| Q-5 | **Credit cost per meter** (sync run, recompute, presence page, report render, brief issued, agent action, storage, seats) | All rates ASSUMED in `packages/schema/credit-rates.json`; measure the first 90 days | Set from measured usage | Chairman with actuary | M2 |
| Q-6 | **Overage and ceiling.** Overage multiplier and what happens at 100% | Multiplier 1.5 (config); at 100%: alert plus Founder queue item, optional jobs paused until the Founder lifts the ceiling, overage recorded in credits, never auto-purchased; first-30-day usage capped at 1× allowance before overage | 1.5× (brief); internal price menu says 1.5-2× cost plus markup; hard stop for Core | Chairman | M2 |
| Q-7 | **Presence audit during the paid review.** It is a Partner feature; may staff run it for a prospect in `review` status? | Yes: staff may run it in `review`; clients can request it only on Partner | Partner-only; included in every paid review | Chairman | M1 |
| Q-8 | **Approval delegation.** Can anyone other than the Founder approve when he is unavailable? Should messages sent in a client's name also need the client owner's approval? | Founder only; no client co-approval | Named deputy with step-up; client co-approval per tenant | Chairman | M2 |
| Q-9 | **Client login.** Passkeys plus TOTP fallback, accounts from invite codes handed over by the Founder; no system email | As stated | Add email magic link plus TOTP (needs an email sender, which is an outbound channel) | Chairman with cybersecurity | M1 |
| Q-12 | **Creator brand:** name, domain, and whether it runs in a separate Cloudflare account | Separate deployment in the same account; placeholders for name and domain | Separate account (stronger separation, more admin) | Chairman | before the first creator tenant |
| Q-18 | **Repo scope.** DECISIONS records the repo as "templates and documents only, never client data"; it will now hold code. The local `hushline-repo` also contains internal pricing and decisions | Hand the coder `specs/` only; do not push `docs/price-menu.md` or `DECISIONS.md` into the code repo or paste them to the coder | Separate private docs repo; rename the code repo | Chairman | M0 |
| Q-19 | **Brand name in copy.** The package uses "Hushline Management"; the repo documents were renamed to match at 2:36 PM ET. The GitHub repo is still named "Notations-Management-Systems" | Copy linter flags "Hushline Management Systems" and "Inc." | Confirm; decide whether to rename the GitHub repo | Chairman | M0 |
| Q-21 | **Who reviews and merges** the coder's pull requests; branch protection settings | One human review required; CI required; the Chairman merges | A named member reviews first | Chairman | M0 |
| Q-22 | **Domains** for the client portal and staff console (name clearance and trademark search pending; known similar mark "Hush Line") | Placeholders | Register after clearance | Chairman with counsel | M1 production |
| Q-23 | **Command scope** beyond Operator (depth, hours cap, service levels) besides the Market Brief | Config only; no extra features | Define after measured hours | Chairman | M2 sales |
| Q-25 | **Hours caps per tier** | Placeholder caps per tenant; 80% alert | Set from measured delivery hours | Chairman | M2 |
| Q-26 | **Standing permissions** (pre-approved templates with caps) | Built but disabled by flag | Never enable; enable per template | Chairman | v2 |
| Q-16 | **Market Brief first niches and sources.** Which niche first (reviewers suggested coaches, then real-estate team leads and business brokers), which organisation-level sources, and who reviews each source's terms | Synthetic niche config only; Founder records terms review per source | Pick one niche; name a source reviewer | Chairman with intelligence and social members | M3 |
| Q-28 | **Market Brief licence for Core** clients | Off | Add-on capability flag | Chairman | M3 |
| Q-32 | **Cloudflare account setup** (Workers Paid plan needed for Vectorize and higher limits; Access application; secrets) | The Chairman creates accounts and resources using the runbooks; the coder never does | | Chairman | M1 |
| Q-34 | **External penetration test** before the first managed client | Deferred to v2 by cybersecurity; Counsel recommends one before M2 | Before M2; before M3 | Chairman | M2 |

## B. Privacy and legal (Chairman sign-off; counsel review)

| ID | Question | Default (ASSUMED unless noted) | Decides | Blocks |
|---|---|---|---|---|
| Q-11 | **Data location.** Cloudflare offers no Canadian storage location; D1 and R2 jurisdictions are EU, US or FedRAMP only and location hints are best effort. Approve the disclosure text (`ARCHITECTURE.md` §13); decide whether to accept EU tenants (jurisdiction `eu`); clarify Exoscale's role (the DPA outline lists Exoscale as host; this package uses Cloudflare only) | Disclosure required and recorded before any real data; CA/US tenants use the `enam` hint with read replication off; EU tenants disabled by flag; Exoscale unused | Chairman with counsel | M1 |
| Q-13 | **Retention values** | Client-customer personal data: term end + 30 days; raw uploads 90 days; decision records at least 1 year (metadata archive if the tenant is deleted sooner); audit 24 months; incidents and deletion receipts 24 months; usage 6 years (accountant to confirm); consent records life of tenant + 24 months; export ZIPs 7 days; brief excerpts 12 months | Chairman with counsel and accountant | M1 |
| Q-14 | **Aggregate suppression thresholds** | At least 10 records per cell; at least 3 tenants per pooled cell | Chairman with privacy officer | v2 (WO-023) |
| Q-15 | **Aggregate export to Notation Systems.** Which metrics, cadence, receiving system, consent wording; controller analysis | Not built until approved | Chairman with counsel | v2 |
| Q-17 | **French-first (Bill 96)** for Quebec clients: portal, reports, contracts | Strings externalised in v1; French before the first Quebec client | Chairman with counsel and linguist | first Quebec client |
| Q-27 | **Automated decision notice** (Quebec s.12.1) wording for the decision queue, and who handles review requests | Item page shows rule, inputs and a human-review line; requests go to the rights-request register | Counsel | M2 |
| Q-33 | **Incident notification targets** (hours to notify a client) | Not set in code; register records dates | Counsel | M1 contracts |
| Q-35 | **PIA before the first Quebec client** (transfer outside Quebec) | API requires `pia_status` recorded; readiness check marks it manual | Privacy officer | first Quebec client |

## C. Technical choices that members split on (Counsel's ruling in this package; Chairman may override)

| ID | Topic | Positions | Package choice |
|---|---|---|---|
| Q-10 | Per-tenant D1 selection | Lead engineer prefers runtime selection from a registry over many static bindings. Database architect and cybersecurity: static bindings generated at deploy, onboarding as a reviewed deploy (about 5,000 bindings per Worker) | Static generated bindings; no shared-table fallback. Revisit by ADR if redeploys become a burden. Production registry file kept outside the repo (location to decide) |
| Q-29 | Per-record encryption of customer fields | Database architect: v1. Privacy officer and pipeline engineer: v2 | v2; v1 minimises instead (no names, emails or phones stored; only opaque provider customer references) plus per-tenant keys |
| Q-30 | R2 layout | Privacy officer: bucket per tenant. Database architect and cybersecurity: one bucket, prefix per tenant, objects encrypted with the tenant key | Prefix plus per-tenant encryption; EU tenants in a separate EU-jurisdiction bucket |
| Q-36 | Market Brief text | Pipeline engineer: facts and counts only, never copied text. Data quality: retain a source excerpt to verify | Short PII-stripped excerpt (≤ 300 chars) kept internally for the VERIFIED check, never published |
| Q-37 | Audit store | Database architect: audit table in each tenant DB. Privacy officer and cybersecurity: separate store via Durable Object | Separate audit D1 written through a per-tenant Durable Object; survives tenant deletion; metadata only |

## D. Quality and product defaults (ASSUMED, sign-off wanted)

| ID | Value | Default |
|---|---|---|
| Q-24 | INCOMPLETE threshold | completeness < 0.95 |
| Q-24 | STALE threshold | 2 × refresh cadence |
| Q-24 | Schema tolerance | any quarantined row on a required field → SCHEMA_FAIL |
| Q-24 | Drift warning | 3 × median absolute deviation over 8 periods |
| Q-24 | Decision minimum-count floor | 3; per-metric `min_n` and thresholds in the registry |
| Q-24 | Visible grade 4-5 items | 5 |
| Q-31 | Limits | CSV upload 10 MB; presence audit 25 pages, depth 1, 1 request/s; login attempts 10 per 15 min |
| Q-31 | Approval expiry | 7 days |
| Q-31 | Market Brief | trend needs ≥ 3 items from ≥ 2 independent origins; source terms re-review every 180 days; human sample 10% (min 3) |

## E. Conflicts noted while assembling the package
1. **Name:** the brief says "Hushline Management" (never "Systems" or "Inc."). When I started reading, the repo documents said "Hushline Management Systems"; they were renamed to "Hushline Management" at 2:36 PM ET while this package was being written. Still open: the GitHub repo name "Notations-Management-Systems" (Q-19).
2. **Repo purpose:** DECISIONS (1:07 PM) designates the repo for templates and documents; the build puts code there and internal pricing sits beside the specs locally (Q-18).
3. **Hosting:** the DPA outline, the privacy-policies outline and the launch checklist still name Exoscale as host; the stack default is Cloudflare. The subprocessor list, the data-location text and the launch checklist item need updating (Q-11).
4. **Telegram:** the brief says "commercial side"; repo documents say "the social subsidiary". Both agree no end-customer data goes on Telegram (Q-2, WO-024).
5. **Overage basis:** the brief says about 1.5×; the internal price menu says 1.5-2× cost plus markup; the product manager says never auto-purchase at 100% (Q-6).
6. **Presence audit tier:** Partner-only per the tier list, but useful in the paid review (Q-7).
7. **Client login:** cybersecurity allows email link plus TOTP; the no-outbound rule and absence of an email sender led this package to passkeys and invite codes only (Q-9).
8. **Wording in source notes:** the segment value map uses "compliance record-keeping" (a banned-word family in client copy; say "licensing record-keeping") and names a specific subscription platform; neither should appear in client-facing copy.
9. **Work-order numbering in member reviews** (lead engineer WO-01 to WO-12; data quality cites WO-07 and WO-09) differs from this package's WO-000 to WO-024. This package's numbering governs.

## F. MCP phase (added Oct 8 2026; see `MCP.md`)

### F.1 New questions

| ID | Question | Default in this package | Options | Decides | Blocks |
|---|---|---|---|---|---|
| Q-38 | **Chairman's ruling on Client MCP.** May client data reach the client's own chosen AI assistant through Client MCP, as the single exception in `PREAMBLE.md` §5.5? | No ruling recorded: `client_mcp_ruling` is empty, so no tenant can be enabled. Client MCP code may be built and merged dark | Permit as specified in `MCP.md` §2.2; permit after first PIA only; do not permit (Client MCP stays dark) | Chairman with privacy officer | Enabling any tenant (M4b launch) |
| Q-39 | **MCP refresh lifetime** | Mirrors the client session: refresh family 8 h absolute and 30 min idle; access token 10 min; grant re-consent every 90 days (ASSUMED) | Cybersecurity proposal: 7 days idle, 30 days absolute; 24 h absolute | Chairman with cybersecurity | M4a launch (default usable) |
| Q-40 | **Customer personal data over Client MCP** (privacy officer's opt-in `client.read.customer_pi` for draft bodies and recipients) | None in v1; no such scope exists | v2 opt-in with step-up and a fresh acknowledgement; never | Chairman with privacy officer | v2 |
| Q-41 | **Viewer grants** (technologist: viewers may hold read grants) | Only client_owner creates grants | Read-only viewer grants approved by the owner and the Founder | Chairman | M4b (default usable) |
| Q-42 | **Processor duties for client-instructed disclosures** under PIPEDA, Law 25 and US state laws, and the DPA clause text (the GDPR reading is VERIFIED by the privacy officer; others UNVERIFIED) | DPA clause as outlined in `MCP.md` §12; Client MCP stays off until counsel confirms | Counsel opinion; added contractual terms | Counsel with privacy officer | M4b |
| Q-43 | **MCP for Core tier** | `mcp_brief` and `mcp_client` off for Core | Brief add-on (ties to Q-28); read-only Client MCP | Chairman with product manager | none |
| Q-44 | **Creator-brand MCP** | None in v1: no MCP hostname in the creator deployment | Later: business numbers only, no personal-data scope, no Market Brief MCP (privacy officer) | Chairman with privacy officer | none |
| Q-45 | **Assistants that need a static bearer token** (possibly Grok through its API) | Not supported; OAuth only | Per-client static keys with the same tenant and scope binding (weaker: no rotation, no PKCE); wait for OAuth support | Chairman with cybersecurity | none |
| Q-46 | **Standalone Market Brief licences** for non-tenants | Deferred; licensees must be tenants with `mcp_brief` | Later: licence terms, controller analysis, source terms that allow redistribution, its own grant type | Chairman with counsel | v2 |
| Q-47 | **Ontology source of truth.** Counsel's ontology (core 0.1.0) differs from `packages/schema`: its `signalKinds` include "capability" (the brief only ever emits `discourse`); brand key "notation"; extra segments (logistics_operator, manufacturer) and proposed record types; metric IDs that differ from the WO-008 seeds. `MCP_BRIEF.md` says IDs are checked against "the ontology"; WO-019 builds the vocabulary from schema and registry | `packages/schema` stays the single source of truth; the ontology is imported only after Counsel reconciles it; the ontology README with MCP-exposure notes was not present when this was written | Adopt the ontology as the source and regenerate `vocabulary.ts`; keep both with a CI equivalence check | Counsel with ontology engineer | WO-038; any vocabulary change |
| Q-48 | **MCP ASSUMED defaults sign-off** | Access 10 min; limits 60/min and 1,000/day per grant, 3,000/day per tenant, 10 drafts/hour; weights read 1, series 2, brief 3, draft 10; 200-row cap; 64 KB request and 256 KB response; untrusted text 280 chars; deprecation 90 days; `UNKNOWN_ID` alert above 20% of 50 calls | Set from staging measurements | Chairman | M4a launch (defaults usable) |

### F.2 Conflicts between the MCP reviews and the package, and Counsel's rulings

Reviews used: all five (MCP technologist, cybersecurity specialist, data privacy officer, data product manager, lead engineer). Missing: none. The ontology README (MCP-exposure notes) was not present.

| # | Conflict | Positions | Ruling and reason |
|---|---|---|---|
| F-1 | Client MCP versus Q-3, WO-019 and the never-do rule | Technologist and cybersecurity: blocked until a ruling, a PIA, disclosure and consent. WO-019: MCP is v2 | **Counsel ruling 2.** Single exception, only through Client MCP, for tenants that clear the four gates (`MCP.md` §2.2). PREAMBLE §5.5, the README never-do list, Q-3 and WO-019 updated to match |
| F-2 | Placement | Lead engineer: Client MCP as a route on `workers/api`, Brief tools on the same endpoint, to avoid a fourth tenant-bound worker. Technologist and cybersecurity: separate `workers/mcp` and `workers/mcp-brief` | **Separate workers** (Counsel rulings 1 and 6), both in `gen-wrangler`. Least-privilege bindings (no vault, Dispatcher or fetch), a structural no-tenant guarantee for the Brief, and cookie isolation by host. The cost of one more generated binding set per onboarding deploy is accepted |
| F-3 | Order | Technologist and cybersecurity: Brief first | **Market Brief MCP first** (ruling 1) |
| F-4 | Scope names | Technologist `client.read` and `client.drafts.create`; privacy officer `client.read` and `client.read.customer_pi`; lead engineer `tools:read` and `drafts:create`; product manager `client:read`, `client:draft`, `brief:<niche>:read`; cybersecurity asked Counsel to unify | `brief:read`, `client:read`, `client:draft`. The niche comes from `brief_licence` at call time, never from the scope, so entitlements are never baked into the credential (the product manager's own warning) |
| F-5 | Who may connect | Technologist: viewers may hold read grants. Others: owner only | **Owner only, with step-up and Founder approval.** Connecting is a controller-level decision about disclosure (Q-41) |
| F-6 | Customer personal data | Privacy officer: opt-in scope. Technologist and cybersecurity: no recipients or bodies at all | **None in v1** (Q-40). No current use case needs it, and it is the largest leak path |
| F-7 | Access-token lifetime | Cybersecurity 10 min; privacy officer 15 min; technologist "short" | **10 minutes.** The strictest proposal costs little with refresh |
| F-8 | Refresh lifetime | Cybersecurity: 7 days idle, 30 absolute, needing a ruling beside the 8 h session | **Mirror the session: 8 h absolute, 30 min idle,** rotation and reuse detection (ruling 4). Longer families go to Q-39 |
| F-9 | Revocation latency | Cybersecurity: up to 30 s if cached. Privacy officer: immediate | **No cache; the grant row is re-read per call.** One D1 read per call is affordable, and immediate is simpler to prove |
| F-10 | Client registration | Technologist: CIMD or DCR. Cybersecurity: pre-registered only | **Pre-registered only;** CIMD in v2. CIMD needs outbound fetches from an auth path, and the MCP side has no fetch purpose |
| F-11 | Tenant argument handling | Technologist and lead engineer: ignore and audit (as the portal does). Cybersecurity: `INVALID_INPUT` and audit | **Arguments: `INVALID_INPUT` plus `tenant_mismatch`.** Strict schemas reject unknown keys anyway, and the model never believes it switched clients. **Headers: ignored and audited,** as in the portal. The lead engineer's test is renamed accordingly |
| F-12 | OAuth library and store | Lead engineer: `@cloudflare/workers-oauth-provider` needs KV, which is not in the stack and fails CI | **Grants in control D1, no KV.** KV's eventual consistency would also delay revocation. An exemption needs an ADR |
| F-13 | Resources and prompts | The earlier Counsel draft had both. Lead engineer, technologist and cybersecurity: none | **Tools only.** Resources would be a second read path around the tool pipeline. Metric definitions become the `getMetricDefinition` tool |
| F-14 | Presence findings | Product manager: Partner only. Technologist: defer | **Deferred.** Page-derived text is the richest injection surface; revisit after the red-team pack has run on live tools |
| F-15 | Brief tools | Technologist `list_trends`; product manager `listBriefTopics`; cybersecurity and privacy officer: enum selectors only, no filters | **Four enum-only tools** (`MCP.md` §6.1). Filters enable differencing |
| F-16 | Unlicensed niche response | Cybersecurity: 404. Product manager: `UNKNOWN_ID` | **`UNKNOWN_ID` tool error,** the tool-layer equivalent of the portal's 404 and consistent with cross-tenant IDs |
| F-17 | Brief thresholds | Privacy officer: banding, rounding, complementary suppression, at least 10 records and 3 tenants. WO-022: at least 3 items from 2 origins | **Distinct rules (ruling 5; `MCP.md` §8).** WO-022 minimums apply to public-source trends. Q-14 pooling rules apply only to cells built from tenant data, which do not exist before WO-023 |
| F-18 | Consent purpose | Technologist `mcp_client_access`; product manager reuse `model_processing`; privacy officer `client_ai_connection` | **`client_ai_connection`** as the tenant's written opt-in (ruling 2), with the vendor and region recorded on each grant. `model_processing` keeps meaning our own processing |
| F-19 | Meter names | `mcp_calls` (technologist, privacy officer); `mcp_reads` (product manager); `brief_mcp_fetch` (privacy officer) | **`mcp_calls`, `brief_mcp_calls`;** drafts stay `agent_actions`. The product manager's weights are adopted as ASSUMED |
| F-20 | Ceiling behaviour | Technologist, product manager and cybersecurity: refuse at the ceiling | **Ruling 7:** the call in flight finishes and is flagged; later calls get `CEILING_REACHED`; Founder alerted; no auto-purchase |
| F-21 | Daily limit | Earlier Counsel draft 2,000; cybersecurity 1,000 | **1,000 per grant per day** (ASSUMED, Q-48) |
| F-22 | Audit actor and events | Technologist: actor `agent_tool`. Cybersecurity: `mcp_client`. Privacy officer: `mcp.read` with `fields_returned` | **Actor `mcp_client`** separates outside assistants from internal tools. Events are `mcp.read`, `mcp.draft`, `mcp.denied`; keys are `grant_id` and `fields_returned`, because WO-005 rejects keys containing "token" or "name" |
| F-23 | Ontology MCP | Technologist: stdio. Cybersecurity: static hashed JSON first. Privacy officer and lead engineer: defer | **v2:** static JSON first, then stdio; a remote server is a later decision |
| F-24 | Protocol revision | Technologist: at least 2025-06-18, verify. Lead engineer: currently 2026-07-28 | **A configured list, verified at build time,** recorded in ADR-0022 |
| F-25 | Rate-limit location | Lead engineer: in shared `invokeTool` | **Adopted** (WO-025), so HTTP and MCP share it |
| F-26 | Plugin bundle | Technologist only | **Optional and unpublished** (WO-036) |
| F-27 | Founder approval per grant | Product manager and cybersecurity: yes; technologist silent | **Adopted** (approval kind `mcp_access`) |
| F-28 | Static-bearer assistants | Technologist: Grok may need a static token | **Not supported** until reviewed (Q-45); vendor notes say "verify at build time" |
| F-29 | Lead engineer's earlier review (layout, preview environment, staging approval) | Superseded by his MCP review | The package governs, as before |
| F-30 | Ontology versus specs | See Q-47 | `packages/schema` governs until Counsel reconciles |
