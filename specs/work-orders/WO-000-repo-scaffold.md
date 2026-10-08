# WO-000: Repo scaffold and tooling

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-000 | v1, launch-critical | M0 | none | one session |

## Goal
Create the empty monorepo skeleton so every later work order has a place to put code, a single `pnpm verify` command, and synthetic-only local development.

## Context and dependencies
- Read: `PREAMBLE.md` (all), `ARCHITECTURE.md` §3, §4, §7, §9, §15.
- The repo is empty. Do not copy anything from other repos or documents into it except `specs/`.

## Scope
**In:** pnpm workspace; TypeScript strict base config; ESLint and Prettier; Vitest; empty packages, workers and apps from `ARCHITECTURE.md` §9 each with `package.json`, `tsconfig.json`, `src/index.ts`; base wrangler configs (no real resource IDs; placeholders `REPLACE_AT_PROVISIONING`); `.gitignore`; `.dev.vars` generator; ADR template and ADR-0001, ADR-0002; `docs/assumptions.md`; root scripts.
**Out:** CI workflows (WO-001), any storage logic, any UI beyond a placeholder page, any Cloudflare account action.

## Files and modules to create
- `package.json` (root, private, `packageManager` pnpm), `pnpm-workspace.yaml`, `tsconfig.base.json`, `.eslintrc.cjs` or `eslint.config.js`, `.prettierrc`, `vitest.workspace.ts`, `.nvmrc`, `.editorconfig`
- `.gitignore` (start from the block below)
- `apps/web`, `apps/console` (Vite + React placeholder rendering the brand display placeholder)
- `workers/api`, `workers/console`, `workers/jobs`, `workers/brief`: `src/index.ts` with a Hono app exposing `GET /health` returning `{ ok: true, worker, version }`; `wrangler.base.jsonc`
- `packages/*` as listed in `ARCHITECTURE.md` §9, each exporting a placeholder `export const PACKAGE = '<name>'`
- `packages/schema/brands/hushline.json`, `packages/schema/brands/creator.json` (fields in `DATA-MODEL.md` §4.1; placeholders for names and domains)
- `infra/scripts/dev-secrets.ts` (writes git-ignored `.dev.vars` per worker with random local-only keys)
- `docs/adr/0000-template.md`, `docs/adr/0001-cloudflare-stack.md`, `docs/adr/0002-monorepo-layout.md`
- `docs/assumptions.md` (table: value, default, config location, status ASSUMED, open question ID)
- `tests/README.md` (what lives in `tests/`)

`.gitignore` must include at least:
```
node_modules/
dist/
.wrangler/
.dev.vars
.env
.env*
*.env
secrets/
**/secrets/
*.key
*.pem
*.p12
*.pfx
credentials*.json
*token*.json
data/
**/data/
exports/
uploads/
*.csv
*.tsv
*.xlsx
*.xls
*.ods
coverage/
.DS_Store
```

## Interfaces and types
```ts
// workers/*/src/env.ts (placeholder, extended later)
export interface BaseEnv { BRAND: 'hushline' | 'creator'; ENVIRONMENT: 'local' | 'staging' | 'production'; }
```
Root scripts (must exist even if some are placeholders that exit 0 with a "not yet implemented in WO-001" message):
`dev`, `build`, `typecheck`, `lint`, `test`, `test:isolation`, `migrations:check`, `copylint`, `metrics:check`, `licenses:check`, `secrets:scan`, `secrets:residue`, `dev:secrets`, `verify` (runs all of the above in order and fails on the first failure).

## Steps
1. Initialise the workspace and base configs (TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
2. Create every directory from `ARCHITECTURE.md` §9 with minimal compiling code.
3. Add Hono `GET /health` to each worker with a Vitest test using `@cloudflare/vitest-pool-workers`.
4. Add the placeholder React apps (one page each, strings from `packages/ui/src/copy/en.ts`).
5. Write `dev-secrets.ts`; confirm `.dev.vars` is ignored.
6. Write ADR template, ADR-0001, ADR-0002 from `ARCHITECTURE.md`.
7. Run `pnpm verify`.

## Acceptance criteria (automated tests; exact names)
- [ ] `workers/api/test/health.test.ts` › `GET /health returns ok for api`
- [ ] same for `console`, `jobs`, `brief` (`GET /health returns ok for <worker>`)
- [ ] `tests/repo/layout.test.ts` › `every directory from ARCHITECTURE section 9 exists`
- [ ] `tests/repo/gitignore.test.ts` › `gitignore blocks csv, env, dev.vars, keys and data folders` (uses `git check-ignore` on sample paths)
- [ ] `tests/repo/no-secrets-in-wrangler.test.ts` › `base wrangler configs contain only placeholders`
- [ ] `tests/repo/brand-config.test.ts` › `brand configs validate and creator forbids pooling and market brief`
- [ ] `pnpm verify` exits 0

## Security and privacy notes
- No real domains, names, account IDs or database IDs. Placeholders only.
- `.dev.vars` values are random per machine and never committed.

## Definition of done
Global definition in `README.md`, plus: a fresh clone runs `pnpm install && pnpm dev:secrets && pnpm verify` successfully.

## Report to return
`PREAMBLE.md` §9, plus: the Node and pnpm versions used; the exact list of root scripts and which are placeholders; the tree of created directories (depth 2).
