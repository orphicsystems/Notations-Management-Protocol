# WO-007: Connector framework, job runner and CSV upload connector

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-007 | v1, launch-critical | M1 | WO-003 to WO-006 | one session (split after step 4: framework and jobs, then CSV) |

## Goal
A connector framework with versioned manifests and field allowlists, a fair and retrying job runner on Queues, the data-location disclosure gate, and the first connector: CSV upload by the client owner, normalised into versioned source records with full provenance.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.1, §8, §13; `DATA-MODEL.md` §1.5-§1.7, §4.6, §4.7, §4.16, §4.23 (`job`); `PREAMBLE.md` §5.4, §5.7.

## Scope
**In:** `packages/connectors` (manifest types, registry, field allowlists with data classes, record-type schemas, creator brand profile, normaliser, upsert with hash no-op, quarantine); job framework (`job` rows, `{job_id}` messages, backoff with full jitter, 5 attempts, DLQ, per-tenant concurrency cap 2, round-robin dequeue, `SyncLock` DO); consent service for `data_location_disclosure` with portal page; CSV upload route and mapping UI; tenant migrations for connector tables; usage meter calls (`sync_runs`, `connectors_active`, `storage_bytes`) via `UsageSink`; ADR-0010, ADR-0011.
**Out:** OAuth (WO-017); metric computation (WO-009); webhooks (v2).

## Files and modules to create
- `packages/connectors/src/manifest.ts`, `registry.ts`, `recordTypes.ts`, `allowlist.ts`, `profiles.ts`, `normalise.ts`, `upsert.ts`, `quarantine.ts`, `csv/{parse.ts,mapping.ts,connector.ts}`, `index.ts`
- `packages/schema/src/recordTypes/*.ts` (Zod schema per `RecordType` with allowlisted attribute fields and data classes)
- `workers/jobs/src/runner.ts`, `workers/jobs/src/fairness.ts`, `workers/jobs/src/do/SyncLock.ts`, `workers/jobs/src/handlers/ingestBatch.ts`
- `workers/api/src/routes/connectors.ts` (`GET /api/connectors`, `POST /api/connectors/csv` create, `POST /api/connectors/csv/upload` multipart, `GET /api/connectors/:id/runs`), `workers/api/src/routes/consents.ts` (`GET/POST /api/consents`, `POST /api/consents/:id/withdraw`)
- `apps/web/src/pages/{Connectors,CsvUpload,DataLocation}.tsx`
- `infra/migrations/tenant/0002_connectors.sql` (connector, connector_token, sync_run, ingest_batch, source_record, quarantine), `infra/migrations/control/0004_consents_jobs.sql` if needed
- `packages/test-utils/src/fixtures/*.json` (synthetic rows per record type; CSV strings are built in memory by `toCsv()` in tests)
- `docs/adr/0010-content-addressed-raw.md`, `0011-allowlists-and-data-classes.md`, `docs/connectors.md`

## Interfaces and types
```ts
export interface FieldSpec { name: string; dataClass: Exclude<DataClass, 'credential_ref'>; type: 'string' | 'integer' | 'money' | 'date' | 'datetime' | 'enum'; required: boolean; enumValues?: string[] }
export interface ConnectorManifest {
  provider: string;                // 'csv' or provider key
  version: string;                 // semver
  kind: 'csv' | 'oauth';
  objects: { recordType: RecordType; fields: FieldSpec[]; idField: string; originField?: string; derivedFrom?: string }[];
  sourceOfRecordFor: RecordType[];
  originGroup: string;             // sources sharing an origin group never corroborate each other
  expectedCadenceS: number;
  readScopes: string[];            // oauth only
  hosts: { api: string[]; token?: string[] };
}
export interface CsvMapping { id: string; version: number; recordType: RecordType; columns: Record<string, string>; dateFormat: string; currency: string; idColumn: string; originColumn?: string; }
export interface IngestOutcome { batchId: Id<'bat'>; received: number; written: number; unchanged: number; quarantined: number; droppedColumns: number; }

export const PROHIBITED_KEY_PATTERNS: RegExp[]; // health, diagnos, medical, fan_, subscriber_name, username, handle, sexual, biometric, sin, ssn, passport, licence_number, card, pan, cvv
export const PERSON_KEY_PATTERNS: RegExp[];     // name, first_name, last_name, email, phone, address, dob: dropped (never stored), counted
export interface BrandProfile { key: 'standard' | 'business_numbers_only'; allowedRecordTypes: RecordType[]; allowCounterpartyRef: boolean }

export interface JobSpec { kind: 'ingest_batch' | 'connector_sync' | 'metrics_compute' | string; tenantId: Id<'ten'> | null; payload: Record<string, string | number>; idempotencyKey: string }
export function enqueue(env: Env, spec: JobSpec): Promise<Id<'job'>>;
export function backoffMs(attempt: number, baseMs?: number, capMs?: number): number; // full jitter
```

## Steps
1. Record-type schemas and allowlists; creator profile allows only `subscription_revenue_aggregate`, `subscriber_count_snapshot`, `payout`, `promo_spend`, `content_post_metrics`, with `counterparty_ref` always null.
2. Job framework: control `job` rows, queue message `{ job_id }`, runner re-resolves the tenant via `contextFromJob`, backoff with full jitter, max 5 attempts, DLQ marks `dlq_at` and notifies staff, per-tenant concurrency and round-robin.
3. Consent service and the data-location page (text from `docs/data-location.md`, placeholder pending counsel). Connector creation and uploads return 409 `DISCLOSURE_REQUIRED` until the consent exists.
4. CSV upload (client_owner, operator assigned, founder): max 10 MB (ASSUMED); parse header first; prohibited key → 422 `PROHIBITED_FIELD` and no write; creator per-fan columns → 422 plus incident `prohibited_ingest`; person columns and unmapped columns dropped and counted; project to allowlisted columns; store projected raw via `blobs.putRaw`; create `ingest_batch`, `sync_run` (declared row count optional → `records_expected_source='declared'`), enqueue `ingest_batch` job.
5. Ingest handler: normalise each row (money to minor units, dates with mapping format in tenant timezone to UTC), validate with the record-type schema, quarantine failures (reason code and field names only), upsert on `(source_system, source_record_id)` with hash no-op, set `origin_id`, `evidence='OBSERVED'`, update `sync_run`, enqueue `metrics_compute`.
6. Mapping UI: pick record type, map columns to allowed fields, preview the first 5 projected rows (projected values only).

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/connectors/csv.test.ts` › `upload without data-location disclosure returns 409`
- [ ] `tests/connectors/csv.test.ts` › `non-allowlisted columns never reach storage`
- [ ] `tests/connectors/csv.test.ts` › `prohibited health column rejects the whole upload with no write`
- [ ] `tests/connectors/csv.test.ts` › `fan_username sent to a creator tenant returns 4xx, writes no row and opens an incident`
- [ ] `tests/connectors/csv.test.ts` › `stored raw object is the projected file, content-addressed and encrypted`
- [ ] `tests/connectors/ingest.test.ts` › `replaying the same batch twice produces no duplicate rows`
- [ ] `tests/connectors/ingest.test.ts` › `changed row creates version 2 and keeps version 1`
- [ ] `tests/connectors/ingest.test.ts` › `missing required field quarantines the row with reason and no values`
- [ ] `tests/connectors/ingest.test.ts` › `every source record carries tenant, source system, record id, origin id, connector version, retrieved_at, sha256, run id and evidence tag`
- [ ] `tests/jobs/runner.test.ts` › `consumer resolves tenant from job row and ignores tenant fields in the message`
- [ ] `tests/jobs/runner.test.ts` › `exhausted retries land in the dead-letter queue and notify staff`
- [ ] `tests/jobs/fairness.test.ts` › `one tenant flooding its queue does not delay another tenant past its window`
- [ ] `tests/jobs/backoff.test.ts` › `full jitter backoff stays within bounds`
- [ ] `tests/connectors/fixtures.test.ts` › `no csv files exist in the repository`

## Security and privacy notes
- Uploaded bytes are processed in memory; the original file is never stored.
- Error responses may name offending column headers (they come from the uploader) but never echo cell values.
- Usage events: `sync_runs` per run, `storage_bytes` per raw object, `connectors_active` on create.

## Definition of done
Global definition, plus: `docs/connectors.md` lists every record type, its allowlisted fields and data classes.

## Report to return
`PREAMBLE.md` §9, plus: prohibited and person key patterns as implemented; the creator profile; queue and DLQ names used in wrangler base configs.
