# Open questions

Status: DRAFT, Oct 8 2026 (ET). Each question names the default this package uses until someone decides, who decides, and which milestone it blocks. Defaults marked ASSUMED are configurable values in code, listed in `docs/assumptions.md`, and need the Chairman's sign-off.

## A. Decisions for the Chairman

| ID | Question | Default in this package | Options | Decides | Blocks |
|---|---|---|---|---|---|
| Q-1 | **Billing entity and payment processor.** Which entity contracts and invoices (Hushline under Notation Systems; creator brand structure)? | No billing integration in v1; the platform exports credit usage only | Separate corporation per brand; holding company invoices; processor choice | Chairman with counsel | M2 (invoicing), not the build |
| Q-2 | **Client messaging channel** for Hushline clients | Portal messages plus manual release of approved drafts; no adapters | WhatsApp Business (currently Notation Systems), Telegram (commercial side), business email, portal only | Chairman | v2 sending (WO-024) |
| Q-3 | **Hosted model policy.** May any hosted model process public or aggregated Market Brief data? Which region and vendor? When will a Quebec Law 25 s.17 privacy impact assessment be done for client data? | Model mode `off`; gateway refuses all calls; Brief extraction is deterministic | Off; local model only; hosted for public/aggregate data behind flag; hosted on client data after PIA | Chairman with privacy officer | v2 model features |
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
