# WO-016: Staging and production deploy configuration, runbooks and readiness checks

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-016 | v1, launch-critical | M1 | WO-000 to WO-015 | one session |

## Goal
Everything the Chairman needs to stand up staging and production safely: per-brand, per-environment wrangler configuration, deploy workflows gated by human approval, post-deploy smoke checks, a production readiness check, and plain-English runbooks. The coder writes these; the Chairman runs them.

## Context and dependencies
- Read: `ARCHITECTURE.md` §3, §5.2, §5.4, §7, §10, §11, §13.

## Scope
**In:** `infra/wrangler/<worker>.<brand>.<env>.jsonc` templates (placeholders only); `gen-wrangler.ts` support for staging and production; `.github/workflows/deploy-staging.yml` (on merge to `main`) and `deploy-production.yml` (manual `workflow_dispatch`, GitHub environment `production` with required reviewer); smoke test script (health endpoints, Access enforcement on console, CSP present, no tenant routes reachable unauthenticated); `pnpm readiness:check --env production` (reads config and the control plane, verifies flags and prerequisites); runbooks; `docs/data-location.md` draft for counsel.
**Out:** creating Cloudflare resources, adding secrets, running deploys (the Chairman does these); paid plan changes.

## Files and modules to create
- `infra/wrangler/*.jsonc` templates; `infra/scripts/gen-wrangler.ts` updates
- `.github/workflows/deploy-staging.yml`, `.github/workflows/deploy-production.yml`
- `scripts/smoke.ts`, `scripts/readiness-check.ts`
- `docs/runbooks/{deploy.md,rollback.md,first-time-setup.md,provision-tenant.md,migrate.md,rotate-secrets.md,staff-access.md,incident.md}` (create or complete)
- `docs/data-location.md`
- `docs/production-readiness.md`

## Interfaces and types
```ts
export interface ReadinessResult { check: string; status: 'pass' | 'fail' | 'manual'; detail: string }
export function readinessChecks(env: 'staging' | 'production'): Promise<ReadinessResult[]>;
```
Readiness checks (all must pass or be marked `manual` with a named owner): `model_mode=off`; `standing_permissions_enabled=false`; `allow_eu_tenants=false`; `CHANNEL_ADAPTERS` empty; Access audience configured; all KEK and session secrets present (presence only, never values); every tenant at the required schema version; audit chain verifies; data-location disclosure text version set; no staging tenant registry entries in production; Workers Logs body capture off; cron count ≤ 3; DLQ bound; `manual`: privacy policy published, DPA reviewed, incident register owner named, Quebec PIA completed before any Quebec tenant (cross-reference to the launch checklist).

## Steps
1. Templates with `REPLACE_AT_PROVISIONING` placeholders; `gen-wrangler.ts --env staging|production --brand hushline|creator`.
2. Deploy workflows using `cloudflare/wrangler-action` or `npx wrangler deploy` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from repository secrets (which the Chairman adds; workflows skip with a clear message when absent). Production requires the protected environment and runs `readiness:check` first.
3. Smoke script run after deploy.
4. Runbooks in plain English, numbered steps, each with "what success looks like" and "if it fails".
5. Data-location draft text from `ARCHITECTURE.md` §13, copy-lint clean, marked "for counsel review".

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/deploy/templates.test.ts` › `templates contain only placeholders and no account or database ids`
- [ ] `tests/deploy/workflows.test.ts` › `production deploy requires the protected environment and runs readiness first`
- [ ] `tests/deploy/workflows.test.ts` › `workflows skip cleanly when deploy secrets are absent`
- [ ] `tests/deploy/readiness.test.ts` › `readiness fails when model_mode is not off`
- [ ] `tests/deploy/readiness.test.ts` › `readiness fails when a channel adapter is registered`
- [ ] `tests/deploy/readiness.test.ts` › `readiness never prints secret values`
- [ ] `tests/deploy/smoke.test.ts` › `smoke checks console rejects requests without Access`
- [ ] `tests/copy/data-location.test.ts` › `data-location text passes copy lint and names the lack of a Canadian location`

## Security and privacy notes
- The coder must not run any deploy or create any resource. Workflows are inert until the Chairman adds secrets.
- Staging uses synthetic tenants only; readiness fails if a production registry file is present in the repo.

## Definition of done
Global definition, plus: `docs/runbooks/first-time-setup.md` lets the Chairman go from an empty Cloudflare account to a running staging environment without asking the coder.

## Report to return
`PREAMBLE.md` §9, plus: the list of resources the Chairman must create (names per brand and environment) and the secrets he must set (names only).
