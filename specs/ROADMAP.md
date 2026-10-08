# Roadmap: Hushline Management platform

Status: DRAFT, Oct 8 2026 (ET). Milestones are gated by outcomes, not dates. Tick a work order only after its pull request is merged with a complete report.

## Milestones at a glance

| Milestone | Outcome | Work orders | Decisions needed first (see `OPEN-QUESTIONS.md`) |
|---|---|---|---|
| **M0 Foundation** | A safe, empty platform: repo, CI gates, schema, per-tenant isolation proven by canary tests, auth and roles, audit chain, vault | WO-000 to WO-006 | Q-18, Q-19, Q-21 |
| **M1 First paid review deliverable** | A prospect in `review` status: CSV upload of business data, money number with freshness and completeness, presence audit of their own site, a review report approved by the Founder and released in the portal, export and deletion working, staging and production deployable | WO-007 to WO-016 | Q-7, Q-9, Q-11, Q-13, Q-22, Q-24, Q-32 (and the launch checklist blockers before real data) |
| **M2 First managed client live** | An Operator-tier client: OAuth connectors syncing read-only, decision queue graded on five levels, weekly digest and monthly letter drafts approved and released manually, typed tools, usage metering and entitlements, full console | WO-017 to WO-021, plus the first real provider work order (WO-017R, written after Q-4) | Q-1, Q-4, Q-5, Q-6, Q-8, Q-23, Q-25, Q-27, Q-34 |
| **M3 Market Brief** | First niche brief released; Command (and Partner) can be offered in that niche | WO-022 | Q-16, Q-28 |
| **M4a Market Brief MCP** (MCP phase; starts only after M3 is merged and verified) | Licensed Command and Partner tenants read Founder-released brief versions from their own assistant over MCP; separate worker with no tenant bindings; OAuth grants approved by the Founder; metered, rate-limited, audited | WO-025 to WO-032, WO-036 part A, WO-037 part A | Q-39, Q-43, Q-45, Q-46, Q-48 |
| **M4b Client MCP** (gated per tenant) | An enabled tenant's own assistant reads minimised metrics and decisions and can create drafts for Founder approval; per-tenant flag `mcp_client_enabled` off by default | WO-033 to WO-035, WO-036 part B, WO-037 part B | **Q-38 (blocks any enablement)**, Q-35, Q-40, Q-41, Q-42, Q-44, Q-34 |
| **v2 backlog** | Aggregate opt-in export to Notation Systems; messaging channels behind the gate; Ontology MCP; deferred items below | WO-023, WO-024, WO-038 | Q-2, Q-3, Q-14, Q-15, Q-26, Q-47 |

## Work-order list

| ID | Title | Release | Milestone | Depends on |
|---|---|---|---|---|
| WO-000 | Repo scaffold and tooling | v1 launch-critical | M0 | none |
| WO-001 | CI, lint, test and guardrail checks (incl. `safeFetch`, copy lint) | v1 launch-critical | M0 | 000 |
| WO-002 | Schema package, core utilities and migrations framework | v1 launch-critical | M0 | 001 |
| WO-003 | Tenant and brand model, tenant-db access layer, isolation tests | v1 launch-critical | M0 | 002 |
| WO-004 | Authentication, sessions and roles | v1 launch-critical | M0 | 003 |
| WO-005 | Audit log and incident register | v1 launch-critical | M0 | 003, 004 |
| WO-006 | Secrets handling and connector token vault | v1 launch-critical | M0 | 003, 005 |
| WO-007 | Connector framework, job runner and CSV upload connector | v1 launch-critical | M1 | 003-006 |
| WO-008 | Metric definitions registry | v1 launch-critical | M1 | 002 (parallel with 007) |
| WO-009 | Metrics computation and money number | v1 launch-critical | M1 | 007, 008 |
| WO-010 | Quality gate and metric envelope | v1 launch-critical | M1 | 009 |
| WO-011 | Client portal shell and dashboard | v1 launch-critical | M1 | 004, 010 |
| WO-012 | Approval gate, outbound draft queue and Dispatcher (no sends) | v1 launch-critical | M1 | 001, 004, 005 (can start after 006) |
| WO-013 | Collection gate and presence audit v1 | v1 launch-critical | M1 | 001, 007 |
| WO-014 | Review report builder | v1 launch-critical | M1 | 010, 012, 013 |
| WO-015 | Export, deletion and retention sweeps | v1 launch-critical | M1 | 006, 012 |
| WO-016 | Staging and production deploy config, runbooks, readiness | v1 launch-critical | M1 | 000-015 |
| WO-017 | OAuth connector framework with a fake provider | v1 launch-critical | M2 | 006, 007 |
| WO-018 | Decision queue (five levels) plus digest and letter drafts | v1 launch-critical | M2 | 010, 011, 012 |
| WO-019 | Typed agent tool layer and model gateway (off) | v1 launch-critical | M2 | 012, 018 |
| WO-020 | Usage metering, credits and tier entitlements | v1 launch-critical | M2 | 007, 012 |
| WO-021 | Operator and Founder console | v1 launch-critical | M2 | 005, 012, 015, 018, 020 |
| WO-022 | Market Brief pipeline v1 | v1, required before selling Command/Partner | M3 | 012, 013, 020, 021 |
| WO-023 | Aggregate opt-in export to Notation Systems | v2 | post-M3 | 009, 012, 015, 020 |
| WO-024 | Messaging channels behind the approval gate | v2 | post-M3 | 012, 016 |
| WO-025 | Shared tool-layer hardening and MCP prerequisites | MCP phase | M4a | M3 exit; 005, 019, 020 |
| WO-026 | MCP server foundation and contract tests | MCP phase | M4a | 025, 016 |
| WO-027 | MCP authorization: OAuth 2.1, grants, scopes, tenant binding, revocation | MCP phase | M4a | 026, 004, 012, 021 |
| WO-028 | MCP output safety and prompt-injection defences | MCP phase | M4a | 026 (parallel with 027) |
| WO-029 | MCP metering, rate limits, entitlements and brief licences | MCP phase | M4a | 025, 027, 020 |
| WO-030 | MCP audit and observability | MCP phase | M4a | 026, 027, 005 |
| WO-031 | Market Brief MCP (built first) | MCP phase | M4a | 022, 026-030 |
| WO-032 | MCP staging, runbooks, readiness and rollback | MCP phase | M4a | 031, 016 |
| WO-033 | Client MCP enablement gates, outside-AI disclosure and opt-in | MCP phase | M4b | 027, 029, 030, 032; M4a launched |
| WO-034 | Client MCP read tools | MCP phase | M4b | 033, 028, 025 |
| WO-035 | Client MCP draft-only write through the approval gate | MCP phase | M4b | 034, 012 |
| WO-036 | MCP onboarding docs and connection guide (A: Brief; B: Client) | MCP phase | M4a / M4b | A: 031, 032; B: 035 |
| WO-037 | MCP security review and red-team pack, launch gate (A: Brief; B: Client) | MCP phase | M4a / M4b | A: 032; B: 035 |
| WO-038 | Ontology MCP (static hashed JSON, then stdio) | v2 | after M4b | 026, 028; Q-47 |

## Dependency graph

```mermaid
flowchart LR
  W0[000 scaffold] --> W1[001 CI] --> W2[002 schema] --> W3[003 tenant-db]
  W3 --> W4[004 auth] --> W5[005 audit]
  W3 --> W5
  W5 --> W6[006 vault]
  W6 --> W7[007 connectors + CSV]
  W2 --> W8[008 registry]
  W7 --> W9[009 compute]
  W8 --> W9 --> W10[010 quality gate] --> W11[011 dashboard]
  W5 --> W12[012 approval gate]
  W7 --> W13[013 presence audit]
  W10 --> W14[014 review report]
  W12 --> W14
  W13 --> W14
  W12 --> W15[015 export + deletion]
  W15 --> W16[016 deploy + runbooks]
  W14 --> W16
  W11 --> W16
  W7 --> W17[017 OAuth]
  W12 --> W18[018 decision queue]
  W11 --> W18
  W18 --> W19[019 typed tools]
  W12 --> W20[020 usage]
  W20 --> W21[021 console]
  W18 --> W21
  W21 --> W22[022 Market Brief]
  W13 --> W22
```

M4 (MCP phase) dependency graph; starts only after M3 exit:

```mermaid
flowchart LR
  M3[M3 exit verified] --> W25[025 tool hardening]
  W25 --> W26[026 MCP foundation]
  W26 --> W27[027 OAuth grants]
  W26 --> W28[028 output safety]
  W27 --> W29[029 metering + licences]
  W27 --> W30[030 audit]
  W28 --> W31[031 Market Brief MCP]
  W29 --> W31
  W30 --> W31
  W31 --> W32[032 staging + runbooks]
  W32 --> W36A[036A Brief guide]
  W32 --> W37A[037A Brief red team]
  W37A --> M4A{{M4a launch}}
  W36A --> M4A
  M4A --> W33[033 Client MCP gates]
  W33 --> W34[034 Client read tools]
  W34 --> W35[035 draft tool]
  W35 --> W36B[036B Client guide]
  W35 --> W37B[037B Client red team]
  W36B --> M4B{{M4b launch; per-tenant enable after Q-38 + gates}}
  W37B --> M4B
  M4B -.-> W38[038 Ontology MCP, v2]
```

## Exit criteria per milestone

**M0 Foundation**
- `pnpm verify` green on `main`; branch protection on.
- Canary suite: 1,000 cross-tenant calls, zero leaks; forged tenant IDs audited.
- Audit chain verifies; editing a row fails verification.
- Seeded synthetic secrets never found in logs, D1, R2 or queues.

**M1 First paid review deliverable**
- A synthetic end-to-end run on staging: disclosure accepted → CSV uploaded → money number with freshness and completeness → presence audit on a test domain the Chairman controls → review report submitted, approved, released → export downloaded → tenant deleted with a receipt.
- Production readiness check passes; launch checklist blockers (entity, privacy officer, incident register, DPA, privacy policies, insurance) done by the Chairman before real data.

**M2 First managed client live**
- First real OAuth provider (per Q-4) connected read-only for one client; syncs fresh; queue shows graded items; the Founder approves and manually releases the first weekly digest.
- Usage alerts and ceiling tested on staging; console daily routine documented.

**M3 Market Brief**
- One niche: sources vetted with terms recorded; release approved with human sample; visible only to entitled tenants in that niche.

**M4a Market Brief MCP** (full list in `MCP.md` §14)
- Brief red-team pack green: zero tenant data reachable, zero unlicensed-niche reads, zero excerpts, label on every result, wrong-audience tokens rejected.
- The Founder approves the Brief catalogue lock; source terms re-reviewed for licensee redistribution; readiness check passes; the Chairman switches `mcp_brief_enabled` on.

**M4b Client MCP** (full list in `MCP.md` §14)
- Client red-team pack green (zero cross-tenant reads, zero sends or approvals by MCP actors, zero customer personal data or canaries out, 0 of 200 invented IDs accepted); external penetration test of OAuth and MCP done (Q-34); DPA clause, opt-in wording and disclosure approved by counsel; two assistant vendors connected end to end on staging with a synthetic tenant.
- Then, tenant by tenant, only after the Chairman's ruling (Q-38), a privacy impact assessment, the updated disclosure and the client's written opt-in: the Founder switches `mcp_client_enabled` on.

## Deferred to v2 (from member reviews and Counsel)
Workers for Platforms or per-tenant Worker isolation; customer-managed keys; external anchoring of audit hashes; client sub-roles and SSO; anomaly detection and sequential testing; external penetration test (recommended before M2; see Q-34); per-record crypto-shredding of customer fields; Cloudflare Data Localization Suite; differential privacy; self-serve portal for end customers; webhook sync; translation and model summarisation in the Brief; any hosted model on client data (after a privacy impact assessment); FX conversion; learned score weights; automatic ownership-group discovery; tuning grades against operator outcomes; cross-client benchmarks; Market Brief licence for Core; information-value and MDL feature scoring for the Brief; self-serve tier changes and overage purchase; French interface; content-addressed verifiable per-tenant history; EU-jurisdiction tenants; creative direction workspace; social-account presence audits; JavaScript rendering for audits. MCP phase deferrals: Ontology MCP (WO-038); standalone Market Brief licences for non-tenants; Client ID Metadata Documents and any dynamic client registration; staff MCP; MCP resources, prompts, sampling and elicitation; presence findings, reports and draft listing over MCP; customer-personal-data scope; viewer grants; creator-brand MCP; vector search over MCP; brief release watermarks.
