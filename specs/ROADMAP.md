# Roadmap: Hushline Management platform

Status: DRAFT, Oct 8 2026 (ET). Milestones are gated by outcomes, not dates. Tick a work order only after its pull request is merged with a complete report.

## Milestones at a glance

| Milestone | Outcome | Work orders | Decisions needed first (see `OPEN-QUESTIONS.md`) |
|---|---|---|---|
| **M0 Foundation** | A safe, empty platform: repo, CI gates, schema, per-tenant isolation proven by canary tests, auth and roles, audit chain, vault | WO-000 to WO-006 | Q-18, Q-19, Q-21 |
| **M1 First paid review deliverable** | A prospect in `review` status: CSV upload of business data, money number with freshness and completeness, presence audit of their own site, a review report approved by the Founder and released in the portal, export and deletion working, staging and production deployable | WO-007 to WO-016 | Q-7, Q-9, Q-11, Q-13, Q-22, Q-24, Q-32 (and the launch checklist blockers before real data) |
| **M2 First managed client live** | An Operator-tier client: OAuth connectors syncing read-only, decision queue graded on five levels, weekly digest and monthly letter drafts approved and released manually, typed tools, usage metering and entitlements, full console | WO-017 to WO-021, plus the first real provider work order (WO-017R, written after Q-4) | Q-1, Q-4, Q-5, Q-6, Q-8, Q-23, Q-25, Q-27, Q-34 |
| **M3 Market Brief** | First niche brief released; Command (and Partner) can be offered in that niche | WO-022 | Q-16, Q-28 |
| **v2 backlog** | Aggregate opt-in export to Notation Systems; messaging channels behind the gate; deferred items below | WO-023, WO-024 | Q-2, Q-3, Q-14, Q-15, Q-26 |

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

## Deferred to v2 (from member reviews and Counsel)
Workers for Platforms or per-tenant Worker isolation; customer-managed keys; external anchoring of audit hashes; client sub-roles and SSO; anomaly detection and sequential testing; external penetration test (recommended before M2; see Q-34); per-record crypto-shredding of customer fields; Cloudflare Data Localization Suite; differential privacy; self-serve portal for end customers; webhook sync; translation and model summarisation in the Brief; any hosted model on client data (after a privacy impact assessment); FX conversion; learned score weights; automatic ownership-group discovery; tuning grades against operator outcomes; cross-client benchmarks; Market Brief licence for Core; information-value and MDL feature scoring for the Brief; self-serve tier changes and overage purchase; French interface; content-addressed verifiable per-tenant history; EU-jurisdiction tenants; creative direction workspace; social-account presence audits; JavaScript rendering for audits.
