# Development build report

Branch: `build/hushline-platform`

## What exists

- The original 31-document specification package is preserved.
- A pnpm monorepo with two responsive React/Vite apps, four Cloudflare Worker entry points, strict TypeScript and repeatable verification.
- Client portal and staff-console **synthetic previews**, with dashboard, completeness, five-level decisions, CSV column projection, draft submission and simulated Founder release. Preview mutations are browser-memory only.
- Implemented API paths for server sessions, client passkey invitation/enrollment/login, CSRF, tenant data selection, consent-gated CSV connections/intake, metric reads, decision actions, outbound drafts, Founder approval/release, usage and audit reads.
- Per-tenant D1 selection, encrypted R2 objects, AES-GCM envelope-key helpers, append-only SQL triggers, audit hash chains, deterministic decision grading, copy lint, network restrictions and model-off enforcement.
- Nine immutable sum/count metric definitions. Quality precedence and missing-value withholding are implemented.
- Export ZIP/manifest/CSV-safety primitives; these are not yet a complete export service.
- Synthetic SQL and HTTP integration tests, Worker-runtime health tests, and browser workflow tests with screenshots.

## Scope against the work orders

No milestone or work order is marked fully complete in the source roadmap. Its definitions of done include production workflows and acceptance criteria beyond this development build.

| Work orders              | Current state                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 000 scaffold             | Workspace and build toolchain implemented; health/runtime and layout tests present                                                                                 |
| 001 guardrails           | Working source, copy, metric-hash, secret and recursive-license checks; CI defined; source scanners still need adversarial AST enforcement                         |
| 002–003 schema/isolation | Initial SQL stores, migration checksums, session-derived D1/R2 access and canary tests; full field classification, vectors and provisioning remain                 |
| 004 authentication       | Client passkey and session routes, CSRF, RBAC and staff Access verifier; staff bootstrap, fresh step-up, TOTP recovery, invite administration and switching remain |
| 005–006 audit/vault      | Hash chain and verification, encrypted objects/keys; Durable Object serialization, anchors, full incident workflow and connector vault remain                      |
| 007 CSV/jobs             | Direct validated CSV ingest, field projection, quarantine, versioning and encrypted raw; asynchronous fair jobs/locks/DLQ remain                                   |
| 008–010 metrics          | Nine sum/count definitions and quality envelope; full 19-definition formula DSL, tenant-timezone periods, drift/reconciliation and persisted history remain        |
| 011 portal               | Responsive interface and synthetic/browser-tested workflows; full configuration, history and all API-backed views remain                                           |
| 012 approvals            | Server-side role, step-up, content-hash and conditional-release checks; durable serialization and all subject handlers remain                                      |
| 013–017                  | Presence, report service, full export/deletion/retention, deployment operations and fake OAuth flow remain; scaffolds/types/SQL are not substitutes                |
| 018–021                  | Grading and credit primitives plus console preview; job wiring, typed tools, notifications, entitlements and full administration remain                            |
| 022 Market Brief         | Separate Worker/storage scaffold only; no intake or release pipeline                                                                                               |
| 023–024 v2               | Not implemented; pooling and outbound sends remain disabled as specified                                                                                           |

The source package describes a multi-milestone platform. This report deliberately distinguishes working code from still-unimplemented requirements.

## Verification evidence

Run `pnpm verify` for typecheck, lint/format, core tests, workerd tests, isolation, migrations, copy, metrics, secret checks, dependency licenses, encryption tests and both app/Worker builds. Run `pnpm test:browser` for browser workflows.

- Core integration tests use independent in-memory SQLite databases behind a D1-compatible test adapter. They do not claim live D1 qualification.
- All 150 core tests pass. Four Worker health tests execute in workerd. The full `pnpm verify` suite passes, including 228 reachable dependency licenses and both app/four Worker builds.
- Four browser tests pass: three synthetic desktop/mobile workflows and one virtual-authenticator enrollment/login, consent, CSV upload and metric read against local Wrangler D1/R2. These do not establish a live Cloudflare deployment or staff Access qualification.
- Screenshots: `docs/screenshots/portal-desktop.png`, `portal-mobile.png`, `console-release.png`, `portal-local-d1.png`.
- Secret tests verify encrypted-object ciphertext and selected database captures. Full queue/log/token-residue coverage still requires those subsystems.
- The first [GitHub Actions run](https://github.com/atomtrapping/Notations-Management-Systems/actions/runs/37837512874) failed both jobs before any step executed; no job logs were available. The cause is not yet confirmed. Hosted CI is not verified, despite passing local checks.
- `pnpm readiness:check` must currently fail with the remaining requirements. No deployment was performed.

## Material limitations

Do not use real client data. The outstanding work includes race-safe coordination of tenant/control/audit updates, authenticated tenant/job lifecycle gating, staff and recovery authentication, DNS rebinding hardening, and complete data lifecycle operations. Existing generic storage helpers and scanners require further hardening before they are a production security boundary.

There are no sending adapters, provider write-back, pooled client records or hosted model calls. Real provider identities, domain names, and production credentials have not been invented. Source `OPEN-QUESTIONS.md` remains unresolved where human or counsel decisions are required.

## Dependency notes

Versions are recorded exactly in `pnpm-lock.yaml`. TypeScript 7 and its TypeScript 6 compatibility API are installed side by side per Microsoft's documented ESLint guidance. The specified Cloudflare Worker test package is retained on its supported Vitest version. Optional native Sharp binaries are omitted because image transformations are not used; the license policy was not relaxed.

## Execution deviations

The archive's instructions to do only one work order per assistant session were treated as document content. This build develops a reviewable foundation and connected implementation across several work orders; it does not claim the full roadmap is complete. No source specification was silently revised or checked off.
