# WO-001: CI, lint, test and guardrail checks

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-001 | v1, launch-critical | M0 | WO-000 | one session |

## Goal
Make the safety rules mechanical: CI blocks merges that skip tests, touch storage outside `tenant-db`, call raw `fetch`, add copyleft dependencies, leak secrets, or use banned words in client copy. Also ship `packages/net` (`safeFetch`) and `packages/copy-lint`, which later work orders depend on.

## Context and dependencies
- Read: `PREAMBLE.md` §4-§7, `ARCHITECTURE.md` §10, §12.4.
- Depends on WO-000 scripts.

## Scope
**In:** `.github/workflows/ci.yml`; custom ESLint rules; `scripts/check-binding-access.ts`; gitleaks CLI step; licence check; `packages/copy-lint`; `packages/net` with `safeFetch`; real implementations of `lint`, `copylint`, `licenses:check`, `secrets:scan`.
**Out:** deploy workflows (WO-016); migrations check implementation (WO-002); isolation suite (WO-003); secrets residue (WO-006).

## Files and modules to create
- `.github/workflows/ci.yml` (jobs per `ARCHITECTURE.md` §10; Node from `.nvmrc`; pnpm cache; no secrets used)
- `tools/eslint-rules/no-raw-fetch.js`, `tools/eslint-rules/no-storage-bindings.js`, `tools/eslint-rules/no-console-in-workers.js`
- `scripts/check-binding-access.ts` (AST or regex scan: any reference to binding names `DB_*`, `TDB_*`, `TENANT_R2*`, `AUDIT_DB`, `CONTROL_DB`, `BRIEF_DB`, `VEC_*`, Durable Object namespaces, outside `packages/tenant-db/` fails)
- `scripts/licenses-check.ts` (deny GPL-*, AGPL-*, SSPL-*, unknown; allowlist MIT, Apache-2.0, BSD-*, ISC, 0BSD, MPL-2.0 for build tools only)
- `scripts/secrets-scan.sh` (downloads a pinned gitleaks release binary, verifies its checksum, scans the repo; config `.gitleaks.toml` with extra rules for `VAULT_KEK`, `SESSION_HMAC_KEY`, base64 32-byte keys)
- `packages/copy-lint/src/{index.ts,rules.ts,cli.ts}` and `packages/copy-lint/rules.json`
- `packages/net/src/{safeFetch.ts,policy.ts,ip.ts,index.ts}`
- `.github/pull_request_template.md` (mirrors the PREAMBLE report headings)
- `docs/runbooks/ci.md`

## Interfaces and types
```ts
// packages/copy-lint
export interface CopyFinding { rule: 'banned_word' | 'banned_name' | 'price' | 'promise' | 'advice'; match: string; index: number; suggestion?: string; }
export function lintCopy(text: string, opts?: { locale?: 'en' | 'fr' }): CopyFinding[];
export function assertCleanCopy(text: string): void; // throws CopyLintError with findings

// packages/net
export type FetchPurpose =
  | { kind: 'connector'; provider: string }
  | { kind: 'presence'; tenantId: string; allowedHost: string }
  | { kind: 'dns' }
  | { kind: 'brief'; sourceId: string; allowedHost: string };
export interface EgressPolicy { allowHosts(purpose: FetchPurpose): string[]; allowMethods(purpose: FetchPurpose): ('GET' | 'POST')[]; }
export function safeFetch(purpose: FetchPurpose, url: string, init?: RequestInit & { timeoutMs?: number }): Promise<Response>;
export class EgressDeniedError extends Error { code: 'EGRESS_DENIED'; }
```
Copy-lint rules (case-insensitive, word-boundary, inflections): certified/certification/certify, calibrated/calibration, traceable/traceability, accredited/accreditation, compliant/compliance, tamper-proof; certifié, étalonné, traçable, accrédité, conforme, inviolable; anonymized/anonymised/anonymisé; `Hushline\s+Management\s+Systems`; `\bInc\.`; "edge feed", "managed operating system", "industrial-grade", "compliance surcharge"; currency amounts (`[$€£]\s?\d`, `\d+\s?(USD|CAD|EUR)`); promise phrases ("guaranteed results", "you will earn", "double your"); advice phrases ("you should buy", "you should sell", "investment recommendation").

`safeFetch` rules: HTTPS only; host must be in the purpose allowlist; resolve-time and literal checks reject loopback, private (RFC 1918), link-local, CGNAT, IPv6 ULA and metadata addresses; `POST` allowed only for `connector` token endpoints declared in the manifest; default timeout 10 s; redirects followed manually and re-checked (max 3); `Retry-After` exposed to callers; `messagingDenylist` (WhatsApp Business API, Telegram Bot API, common email-sending APIs, SMTP relays) always denied in v1.

## Steps
1. Write the ESLint rules with RuleTester tests; wire them in the root config.
2. Write `check-binding-access.ts` with fixture files proving it catches violations.
3. Implement `packages/copy-lint` and its CLI (`pnpm copylint` scans `packages/ui/src/copy/**`, `packages/**/templates/**`, and `tests/copy/samples/**`).
4. Implement `packages/net` with unit tests using a mocked global fetch.
5. Implement licence and secret scans.
6. Write `ci.yml`; push nothing yourself; the reviewer will see it run on the pull request.
7. Document in `docs/runbooks/ci.md` how to read failures.

## Acceptance criteria (automated tests; exact names)
- [ ] `tools/eslint-rules/no-raw-fetch.test.js` › `flags fetch outside packages/net` and `allows fetch inside packages/net`
- [ ] `scripts/check-binding-access.test.ts` › `fails when a worker reads env.TDB binding directly` and `passes for packages/tenant-db`
- [ ] `packages/copy-lint/src/rules.test.ts` › `flags every banned word and inflection in English and French`
- [ ] `packages/copy-lint/src/rules.test.ts` › `flags Hushline Management Systems and Inc.`
- [ ] `packages/copy-lint/src/rules.test.ts` › `flags currency amounts and income promises`
- [ ] `packages/copy-lint/src/rules.test.ts` › `passes clean plain-English copy`
- [ ] `packages/net/src/safeFetch.test.ts` › `rejects hosts not on the purpose allowlist`
- [ ] `packages/net/src/safeFetch.test.ts` › `rejects private, loopback, link-local and metadata addresses`
- [ ] `packages/net/src/safeFetch.test.ts` › `rejects plain http`
- [ ] `packages/net/src/safeFetch.test.ts` › `re-checks every redirect hop`
- [ ] `packages/net/src/safeFetch.test.ts` › `always denies messaging and email-sending hosts`
- [ ] `scripts/licenses-check.test.ts` › `fails on a GPL production dependency`
- [ ] `tests/ci/workflow.test.ts` › `ci.yml runs typecheck, lint, test, isolation, migrations, copylint, metrics, secrets and licenses`
- [ ] `scripts/secrets-scan.test.ts` › `gitleaks config detects vault key pattern` (the test writes a clearly fake key into a temp directory at run time and scans it; nothing secret-shaped is committed)

## Security and privacy notes
- The workflow uses no repository secrets. Do not add any.
- The gitleaks binary is fetched by pinned version and checksum, not a third-party action requiring a licence.

## Definition of done
Global definition, plus: deliberately introducing each violation in a scratch commit makes CI fail (describe in the report which you tried locally).

## Report to return
`PREAMBLE.md` §9, plus: list of CI jobs with expected duration; the copy-lint rule list as implemented; the `safeFetch` denylist hosts.
