# WO-015: Export, deletion and retention sweeps

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-015 | v1, launch-critical | M1 | WO-006, WO-012 | one session (split after step 3: export, then deletion and retention) |

## Goal
A client can get everything we hold for them in standard formats, and a tenant can be deleted completely: D1, every R2 object, vectors, Durable Object storage, pending jobs and the data key, with a metadata-only receipt that states when backup copies age out. Retention rules run nightly.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.7; `DATA-MODEL.md` §4.17, §4.18, §5; `PREAMBLE.md` §5.

## Scope
**In:** `packages/lifecycle` (export builder, CSV escaping, manifest, download links, deletion cascade, receipt, retention sweeper, decision archive); `data_export` and `tenant_deletion` approval subject handlers; job handlers; `infra/scripts/destroy-tenant.ts` (D1 database and Vectorize index removal plus registry update and wrangler regeneration; prints commands; executes only with `--execute` and confirmation); portal pages to request export and deletion (step-up); console pages for status; usage meter `export_jobs`; ADR-0020; runbooks `deletion.md` and `restore.md`.
**Out:** self-serve end-customer portal (v2); per-record crypto-shredding (v2).

## Files and modules to create
- `packages/lifecycle/src/{export.ts,csv.ts,manifest.ts,links.ts,deletion.ts,receipt.ts,retention.ts,archive.ts,subjects.ts,index.ts}`
- `workers/jobs/src/handlers/{exportBuild.ts,tenantDeletion.ts}`, `workers/jobs/src/cron/retention.ts`
- `workers/api/src/routes/lifecycle.ts` (`POST /api/exports`, `GET /api/exports`, `POST /api/exports/:id/link`, `GET /api/exports/download/:token`, `POST /api/deletion-requests`)
- `workers/console/src/routes/lifecycle.ts`
- `infra/scripts/destroy-tenant.ts`
- `packages/test-utils/src/importExport.ts` (test-only re-importer)
- `packages/schema/retention.json`
- `tests/lifecycle/*.test.ts`
- `docs/adr/0020-export-and-deletion.md`, `docs/runbooks/deletion.md`, `docs/runbooks/restore.md`

## Interfaces and types
```ts
export interface ExportManifest { tenant_key: string; schema_versions: Record<string, number>; created_at: string; files: { path: string; sha256: string; rows?: number; bytes: number }[]; metric_definitions: string[] }
export function buildExport(ctx: TenantContext): Promise<{ objectKey: string; manifest: ExportManifest; manifestSha256: string }>;
export function escapeCsvCell(v: string): string; // prefixes ' when the cell starts with = + - @ or tab/CR
export function issueDownloadLink(ctx: TenantContext, exportId: Id<'exp'>, sessionId: Id<'ses'>): Promise<{ token: string; expiresAt: string }>; // 15 minutes, single use, bound to tenant and session
export type DeletionStep = 'block_reads' | 'revoke_connectors' | 'purge_tokens' | 'destroy_dek' | 'delete_r2_prefix' | 'delete_vectors' | 'delete_durable_objects' | 'purge_jobs' | 'archive_decisions' | 'await_infra_drop' | 'write_receipt';
export function runDeletion(env: Env, deletionId: Id<'del'>): Promise<{ steps: { step: DeletionStep; status: 'done' | 'failed'; counts: Record<string, number> }[] }>; // resumable, idempotent per step
export interface RetentionRule { dataset: string; keep: { days?: number; until?: 'term_end_plus_days'; plusDays?: number }; status: 'ASSUMED' | 'CONFIRMED' }
```
ZIP layout: `tables/<table>.jsonl` and `tables/<table>.csv` (every table, every version row), `files/<original-key-suffix>` (decrypted R2 objects), `schema.sql`, `metric-definitions/<id>@<version>.json`, `manifest.json`, `README.txt` (plain-English guide). Export excludes encrypted token tables (credentials are never exported) and states that in the README.

## Steps
1. Export builder streaming table pages (1,000 rows) into `fflate`; CSV escaping; manifest SHA-256 per file; manifest hash audited (`export.ready`).
2. Flow: client_owner requests with step-up → approval request `data_export` → Founder approves → build job → `ready` (due within 30 days of request; target same day) → link issuance (15 min) → download streams from R2 through the Worker after session and tenant checks; ZIP kept 7 days (ASSUMED).
3. Deletion flow: client_owner requests (step-up, typed confirmation) → Founder approves → admin starts execution → steps in order (status `deleting` blocks reads first; revoke at provider through the connector's revoke endpoint, then purge tokens; destroy wrapped DEK; delete every object under `t/<tenant>/`; delete vectors via `vector_map` then drop the index; clear Durable Object storage for the tenant's named objects; mark pending jobs cancelled; copy decision metadata to `decision_archive` when younger than 1 year) → `awaiting_infra` until `destroy-tenant.ts` drops the D1 database and the redeploy removes bindings → receipt with counts and `time_travel_clear_date = completed_at + 30 days`.
4. Retention sweeper (nightly): applies `retention.json` (raw objects 90 days; sessions; invites; export ZIPs; brief raw items; rights request contacts; tenant data at term end + 30 days triggers a staff notification to start deletion, never automatic deletion without Founder approval).

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/lifecycle/export.test.ts` › `export covers every table and all versions and holds no other tenant rows`
- [ ] `tests/lifecycle/export.test.ts` › `export, wipe and re-import: row counts and sha256 match the manifest`
- [ ] `tests/lifecycle/export.test.ts` › `export waits for founder approval`
- [ ] `tests/lifecycle/export.test.ts` › `csv cells starting with = + - @ are escaped`
- [ ] `tests/lifecycle/export.test.ts` › `export never includes connector tokens`
- [ ] `tests/lifecycle/links.test.ts` › `download link expires after 15 minutes and is bound to tenant and session`
- [ ] `tests/lifecycle/deletion.test.ts` › `after deletion: 0 D1 rows, empty R2 listing, 0 vectors for mapped ids, empty durable object storage`
- [ ] `tests/lifecycle/deletion.test.ts` › `after deletion the data key is null and old export links fail`
- [ ] `tests/lifecycle/deletion.test.ts` › `billing, usage, audit and receipt rows remain after deletion`
- [ ] `tests/lifecycle/deletion.test.ts` › `deletion receipt has no content fields and states the time travel clear date`
- [ ] `tests/lifecycle/deletion.test.ts` › `deletion is resumable after a failed step`
- [ ] `tests/lifecycle/deletion.test.ts` › `deletion requires founder approval and admin execution`
- [ ] `tests/lifecycle/retention.test.ts` › `records past retention are gone after the nightly run`
- [ ] `tests/lifecycle/retention.test.ts` › `term end plus 30 days notifies staff and never deletes without approval`

## Security and privacy notes
- Download route never exposes R2 directly; no presigned URLs.
- Restores from D1 Time Travel must replay completed deletions first (`docs/runbooks/restore.md`).

## Definition of done
Global definition, plus: the deletion runbook lists exactly what the admin runs and in what order.

## Report to return
`PREAMBLE.md` §9, plus: ZIP tree for a synthetic tenant; deletion step log for a synthetic tenant.
