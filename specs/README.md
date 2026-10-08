# Hushline Management platform: build specification package

Status: DRAFT v1 for the Chairman's review, Oct 8 2026 (ET). Prepared by Counsel with member reviews (see "Sources" at the end).

This folder tells an outside AI coding assistant ("the coder") exactly what to build, in what order, and how to prove each step works. It goes into the private repo `atomtrapping/Notations-Management-Systems` under `specs/`, which is currently empty.

The platform runs Hushline Management's done-for-you operations for independent operators: a client workspace per tenant, one money number with a freshness and completeness indicator, one five-level decision queue, connectors to the client's own systems, a presence audit of the client's own site, the Market Brief, and a Founder console where nothing leaves the platform without an explicit human approval.

## What is in this package

| File | Purpose | When the coder needs it |
|---|---|---|
| `README.md` | This file: how to run the package | The person driving the coder |
| `PREAMBLE.md` | Standing instructions pasted at the top of **every** coder session | Every session, first |
| `ARCHITECTURE.md` | System context, components, isolation model, data flows, environments, repo layout, CI, security, threat model, ADR list | Every session (paste the sections the work order cites) |
| `DATA-MODEL.md` | Entities, fields, keys, data classes, evidence tags, retention, versioning, migrations | Every session that touches storage |
| `MCP.md` | MCP phase (M4): Market Brief MCP, Client MCP and later Ontology MCP; architecture, auth, catalogue, safety, metering, privacy, launch criteria | Sessions for WO-025 onward |
| `work-orders/WO-000` … `WO-038` | One unit of work per file, in build order (WO-023, WO-024 and WO-038 are v2 backlog) | One per session |
| `ROADMAP.md` | Milestones M0 to M4 mapped to work orders | The person driving the coder |
| `OPEN-QUESTIONS.md` | Decisions still needed from the Chairman, members or counsel | The Chairman |

## Read order (for a person)

1. `README.md` (this file)
2. `ROADMAP.md`
3. `OPEN-QUESTIONS.md` (decide the items marked "blocks M1" before WO-007)
4. `PREAMBLE.md`
5. `ARCHITECTURE.md`, then `DATA-MODEL.md`
6. The work orders WO-000 to WO-022, in number order
7. `MCP.md`, then WO-025 to WO-037 (only once M3 is done, see below); WO-023, WO-024 and WO-038 stay in the v2 backlog

## MCP phase (M4)

**The MCP phase starts only after the M3 work orders (WO-000 to WO-022) are merged and verified against the M3 exit criteria in `ROADMAP.md`.** Do not hand the coder WO-025 or later before then. Within the phase:
- **M4a, the Market Brief MCP, is built first.** It covers public and aggregated data only, runs on a separate worker with no tenant bindings, and needs WO-025 to WO-032 plus part A of WO-036 and WO-037.
- **M4b, Client MCP** (WO-033 to WO-035, plus part B of WO-036 and WO-037), is built behind the per-tenant flag `mcp_client_enabled`, which is off by default. Building and merging it is allowed. Switching it on for any tenant requires the Chairman's ruling (Q-38), a privacy impact assessment, the updated data-location and outside-AI disclosure, and that client's written opt-in recorded as a consent record (`MCP.md` §2.2).
- When pasting context for an MCP work order, include the `MCP.md` sections it cites as well as `PREAMBLE.md`.

## How to run a coder session

1. **One work order per session.** Never combine two. If a work order turns out too large, the coder stops at a clean point, reports, and the next session continues the same work order.
2. **Open a fresh session** and paste, in this order:
   1. the whole of `PREAMBLE.md`;
   2. the work order file (for example `work-orders/WO-007-connector-framework-csv.md`);
   3. the `ARCHITECTURE.md` and `DATA-MODEL.md` sections the work order lists under "Context". If the session can read the repo directly, tell it to read those files instead of pasting.
3. **The coder works on a branch** named `wo/<NNN>-<slug>` (for example `wo/007-connector-csv`) and proposes one pull request to `main`. It never pushes to `main`, never force-pushes, and never merges its own pull request.
4. **The coder returns the report** defined in `PREAMBLE.md` section 9 plus the work-order-specific items. No report, no merge.
5. **A human reviews** (the Chairman, or a member he names): read the report, run `pnpm verify` locally or check the CI run, read the diff for the "never do" list below, then merge.
6. **Record the result**: tick the work order in `ROADMAP.md`, copy any open questions from the report into `OPEN-QUESTIONS.md`.
7. **Move to the next work order** only when the previous one is merged, unless the roadmap marks them as parallel.

## Definition of done (every work order)

A work order is done only when all of these are true:

- [ ] Every acceptance test in the work order exists under the stated name and passes.
- [ ] `pnpm verify` passes locally and in CI (typecheck, lint, unit and integration tests, migration check, copy lint, binding-access check, secret scan, licence check).
- [ ] No test fixture contains real data. All fixtures are synthetic JSON (no CSV files; `.gitignore` blocks `*.csv`).
- [ ] Every state change the work order adds writes an audit event (see `DATA-MODEL.md` "audit_event").
- [ ] No storage binding is touched outside `packages/tenant-db`.
- [ ] No secret, token, credential, real client name, person name or cash figure appears in code, tests, fixtures, docs or commit messages.
- [ ] Any client-facing text passes the copy linter (banned words, banned names).
- [ ] New dependencies are free, open-source, and pass the licence check (no GPL or AGPL in shipped code).
- [ ] Docs updated: the relevant `docs/` page, and an ADR in `docs/adr/` if the work order makes or changes a design decision.
- [ ] The report in `PREAMBLE.md` section 9 is returned in full, including tests run and their results.

## What the coder must never do

- Send, post or publish anything to anyone (email, SMS, WhatsApp, Telegram, social posts, webhooks to third parties). v1 has **no** send adapters. Outbound content is drafted, approved by the Founder in the console, then released manually by a person.
- Write to a client's external system (CRM, payments, calendar, social account). Connectors are read-only in v1.
- Take a tenant ID from a URL path, query string, header, request body or MCP tool argument. The tenant comes only from the server-side session, from the control-plane job record for queue jobs, or from the `mcp_grant` row bound at OAuth consent for MCP calls. Never pass a client's token through to any other service, and never add a generic query, SQL or fetch tool.
- Put two tenants' data in one D1 database, one Vectorize index, or one R2 prefix, or filter a shared store by a `tenant_id` column as the isolation boundary.
- Scrape profiles, harvest email addresses or phone numbers, ignore robots.txt, bypass a CAPTCHA, login or paywall, or crawl any site other than one the client has verified it owns.
- Send client data to any hosted model or outside AI service, except through Client MCP for a tenant that has cleared every gate in `MCP.md` §2.2 (Chairman's ruling, privacy impact assessment, updated disclosure, the client's written opt-in consent). Our own model mode stays `off`.
- Commit secrets, `.env` files, `.dev.vars`, tokens, keys, real data, CSV or spreadsheet files.
- Create cloud accounts, buy plans, add paid services, or run commands against a real Cloudflare account. Provisioning scripts are written by the coder and run by the Chairman.
- Use any banned word in client-facing copy (see `PREAMBLE.md` section 6).
- Put a dollar or other currency price anywhere. Usage is in credits; prices live outside this repo.
- Disable, skip or weaken a test, lint rule or CI gate to get green.
- Change a published metric definition in place, edit an applied migration, or update or delete an audit row.

## Handling the coder's questions

The coder lists open questions in its report instead of guessing on anything in `OPEN-QUESTIONS.md` or anything that touches privacy, outbound messages, tenant isolation or money. Where a work order states a default marked ASSUMED, the coder uses it, keeps it in config (never hard-coded in feature logic), and lists it in the report.

## Package-level cautions for the Chairman

- **Hand the coder `specs/` only.** The local `hushline-repo` also holds `docs/price-menu.md` and `DECISIONS.md`, which contain internal prices and decisions. Do not paste or push those to the outside coder or into the code repo (see `OPEN-QUESTIONS.md` Q-18).
- **Brand name.** This package uses "Hushline Management". The repo documents were renamed to match at 2:36 PM ET on Oct 8; the copy linter still flags the old form "Hushline Management Systems" and "Inc." so it cannot creep back (see Q-19).
- **Synthetic data only** in local and staging. Real client data exists only in production, after the data-location disclosure and the launch checklist blockers are done.

## Sources used for this package

- `hushline-repo/` README, DECISIONS, docs/, playbooks/, legal/, checklists/ (read-only)
- Counsel files: segment value map, corpus insights (Hushline sections), Cloudflare cost and data-location notes (Oct 8 2026)
- Member reviews in `counsel/hms_spec_reviews/`: data-product-manager, database-architect, data-privacy-officer, data-quality-analyst, lead-engineer, cybersecurity-specialist, data-pipeline-engineer
- Counsel rulings of Oct 8 2026 (evidence tags, completeness definition, versioned metric definitions, decision-queue rule, synthetic JSON fixtures, ASSUMED privacy defaults, data-location disclosure)
- MCP phase: Counsel's MCP brief and the five MCP member reviews (MCP technologist, cybersecurity specialist, data privacy officer, data product manager, lead engineer), plus Counsel's MCP rulings of Oct 8 2026 (Market Brief MCP first; Client MCP behind a gated per-tenant flag; capability-based tier gating; tenant bound in the token; distinct brief and pooling thresholds; ceiling behaviour; vendor setup verified at build time)
