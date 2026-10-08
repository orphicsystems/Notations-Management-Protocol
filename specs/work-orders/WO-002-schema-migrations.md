# WO-002: Schema package, core utilities and migrations framework

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-002 | v1, launch-critical | M0 | WO-001 | one session |

## Goal
Create the shared types and enums, core utilities (IDs, time, money, errors, logger with redaction), sink interfaces for audit, usage and notifications, and a forward-only migrations framework with checksums for control, audit, tenant and brief databases.

## Context and dependencies
- Read: `DATA-MODEL.md` §1, §2, §4.2-§4.5, §4.23, §7; `PREAMBLE.md` §3.

## Scope
**In:** `packages/schema` enums and Zod schemas for the control-plane tables in `DATA-MODEL.md` §4.2-§4.5 and §4.23; `columnClasses` map; `packages/core`; initial migrations `control/0001_init.sql`, `audit/0001_init.sql`, `tenant/0001_init.sql` (only `schema_version` plus `tool_invocation` and `vector_map` placeholders), `brief/0001_init.sql` (`schema_version` only); `infra/scripts/migrate.ts`; `pnpm migrations:check`.
**Out:** tenant business tables (added by the work orders that use them), tenant-db access layer (WO-003).

## Files and modules to create
- `packages/schema/src/enums.ts` (exactly as `DATA-MODEL.md` §2), `packages/schema/src/control.ts`, `packages/schema/src/columnClasses.ts`, `packages/schema/src/index.ts`
- `packages/core/src/ids.ts`, `time.ts`, `money.ts`, `errors.ts`, `logger.ts`, `sinks.ts`, `hash.ts`
- `infra/migrations/control/0001_init.sql`, `infra/migrations/audit/0001_init.sql`, `infra/migrations/tenant/0001_init.sql`, `infra/migrations/brief/0001_init.sql`
- `infra/scripts/migrate.ts`, `infra/scripts/lib/registry.ts`
- `infra/tenants/hushline.local.json` with synthetic tenants `ten_demo_a`, `ten_demo_b` (opaque keys `demoa`, `demob`)
- `tests/migrations/migrations.test.ts`
- `docs/data-model.md` (short pointer to `specs/DATA-MODEL.md` plus how to add a migration)

## Interfaces and types
```ts
// packages/core/src/ids.ts
export type IdPrefix = 'ten' | 'usr' | 'mem' | 'asg' | 'ses' | 'inv' | 'pkc' | 'con' | 'tok' | 'run' | 'bat' | 'rec' | 'qrn'
  | 'mtg' | 'mval' | 'qc' | 'dec' | 'dact' | 'drf' | 'apr' | 'stp' | 'aud' | 'inc' | 'use' | 'hrs' | 'cns' | 'exp'
  | 'del' | 'rcp' | 'rr' | 'dom' | 'pa' | 'paf' | 'rpt' | 'nic' | 'src' | 'bri_raw' | 'bri' | 'brf' | 'ref' | 'job' | 'ntf' | 'tool';
export type Id<P extends IdPrefix> = `${P}_${string}` & { readonly __brand: P };
export function newId<P extends IdPrefix>(prefix: P): Id<P>;
export function parseId<P extends IdPrefix>(prefix: P, raw: string): Id<P>; // throws INVALID_ID

// packages/core/src/money.ts
export interface Money { amount_minor: number; currency: string } // integer only; throws on non-integer

// packages/core/src/errors.ts
export class AppError extends Error { constructor(public code: string, public status: number, message: string) }
export const NotFound: (what: string) => AppError; // 404, used for cross-tenant too

// packages/core/src/logger.ts
export interface LogFields { request_id?: string; route?: string; tenant_key?: string; job_id?: string; status?: number; duration_ms?: number; code?: string }
export function log(level: 'info' | 'warn' | 'error', msg: string, fields: LogFields): void; // drops any key not in LogFields

// packages/core/src/sinks.ts
export interface AuditSink { record(e: AuditInput): Promise<void> }
export interface UsageSink { meter(e: { tenantId: Id<'ten'>; meter: Meter; qty: number; idempotencyKey: string; sourceRef: string }): Promise<void> }
export interface NotificationSink { notify(n: { audience: 'staff' | 'client'; tenantId?: Id<'ten'>; kind: string; refType: string; refId: string }): Promise<void> }
export const memorySinks: () => { audit: AuditSink & { events: AuditInput[] }; usage: UsageSink & { events: unknown[] }; notify: NotificationSink & { items: unknown[] } };

// infra/scripts/migrate.ts
export interface MigrationResult { database: string; applied: string[]; skipped: string[]; status: 'ok' | 'checksum_mismatch' | 'error' }
export function runMigrations(opts: { brand: Brand; env: 'local' | 'staging' | 'production'; target: 'control' | 'audit' | 'tenant' | 'brief'; dryRun?: boolean }): Promise<MigrationResult[]>;
```

## Steps
1. Implement enums and schemas; add `columnClasses` covering every column in the control migration.
2. Implement core utilities with unit tests.
3. Write the four initial migrations (control: tables from `DATA-MODEL.md` §4.2-§4.5, §4.12, §4.14-§4.19, §4.23 control parts; audit: `audit_event` with append-only triggers; tenant: `schema_version`, `tool_invocation`, `vector_map`; brief: `schema_version`).
4. Implement `migrate.ts` (local mode uses Miniflare D1; staging and production modes print the wrangler commands and require `--execute` plus an interactive confirmation; the coder never runs them).
5. Implement `pnpm migrations:check`: fresh apply of all targets; apply tenant migrations twice across 25 generated synthetic tenant databases; checksum mismatch detection.

## Acceptance criteria (automated tests; exact names)
- [ ] `packages/core/src/ids.test.ts` › `newId produces prefixed sortable ids` and `parseId rejects wrong prefix`
- [ ] `packages/core/src/money.test.ts` › `rejects non-integer minor units`
- [ ] `packages/core/src/logger.test.ts` › `drops fields outside the allowlist including body and token`
- [ ] `packages/schema/src/columnClasses.test.ts` › `every column in every migration has a data class`
- [ ] `packages/schema/src/columnClasses.test.ts` › `no column name matches the prohibited-class denylist` (health, diagnosis, fan_, sexual, biometric, sin, ssn, passport, card_number, pan)
- [ ] `tests/migrations/migrations.test.ts` › `applies all targets to fresh databases`
- [ ] `tests/migrations/migrations.test.ts` › `second run over 25 tenant databases changes nothing`
- [ ] `tests/migrations/migrations.test.ts` › `edited migration file halts with checksum_mismatch`
- [ ] `tests/migrations/migrations.test.ts` › `audit_event rejects UPDATE and DELETE`

## Security and privacy notes
- `infra/tenants/*.local.json` and `*.staging.json` hold synthetic tenants only. The production registry file is not committed (`.gitignore` entry `infra/tenants/*.production.json`).
- Logger has no "debug dump" mode.

## Definition of done
Global definition, plus: `docs/assumptions.md` lists the INCOMPLETE threshold (0.95) and other defaults introduced here.

## Report to return
`PREAMBLE.md` §9, plus: list of tables created per target; the prohibited-name denylist as implemented.
