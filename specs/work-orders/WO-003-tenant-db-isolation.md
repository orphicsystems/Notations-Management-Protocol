# WO-003: Tenant and brand model, tenant-db access layer, isolation tests

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-003 | v1, launch-critical | M0 | WO-002 | one session (split at step 6 if needed) |

## Goal
Build `packages/tenant-db`, the only module allowed to touch storage bindings, so that a tenant's D1 database, Vectorize index, R2 prefix and Durable Objects are chosen from a server-built `TenantContext` and nothing else. Prove isolation with a canary suite.

## Context and dependencies
- Read: `ARCHITECTURE.md` §3, §5, §9; `DATA-MODEL.md` §1.1, §1.4, §4.1, §4.2; `PREAMBLE.md` §4.
- WO-004 will create real sessions. Here, `TenantContext` is created only by `tenant-db` factory functions that accept a verified session object or a job row; tests use the test factory in `packages/test-utils`.

## Scope
**In:** `TenantContext` and `StaffContext` types; `tenantStore(ctx)`, `controlStore(ctx)`, `auditStore()`, `briefStore()`; binding registry resolution; R2 key builder; in-memory `VectorStore`; tenant status gating (`deleting`/`deleted` block reads); provisioning and wrangler generation scripts (write only, never run against real accounts); isolation and canary test suite; `tenant_mismatch` handling middleware; ADR-0003 to 0006.
**Out:** login and sessions (WO-004); real audit chain (WO-005; use `AuditSink`); encryption of R2 objects (WO-006 adds it; leave a `BlobCipher` interface with an identity implementation flagged `NOT_FOR_PRODUCTION`).

## Files and modules to create
- `packages/tenant-db/src/context.ts`, `registry.ts`, `tenantStore.ts`, `controlStore.ts`, `auditStore.ts`, `briefStore.ts`, `blob.ts`, `vector.ts`, `gate.ts`, `index.ts`
- `packages/tenant-db/src/middleware/tenantMismatch.ts` (Hono middleware)
- `packages/test-utils/src/tenants.ts` (`makeTestTenantContext`, canary seeding)
- `infra/scripts/provision-tenant.ts`, `infra/scripts/gen-wrangler.ts`, `infra/scripts/lib/wranglerCommands.ts`
- `tests/isolation/canary.test.ts`, `tests/isolation/forged-tenant.test.ts`, `tests/isolation/binding-access.test.ts`
- `docs/adr/0003-per-tenant-stores.md`, `0004-tenant-from-session.md`, `0005-tenant-db-choke-point.md`, `0006-brand-deployments.md`

## Interfaces and types
```ts
// packages/tenant-db/src/context.ts
export interface TenantContext {
  readonly kind: 'client' | 'staff' | 'job';
  readonly tenantId: Id<'ten'>;
  readonly brand: Brand;
  readonly actor: { type: 'client' | 'staff' | 'job' | 'agent_tool' | 'system'; id: string; roles: Role[] };
  readonly requestId: string;
  readonly __sealed: unique symbol; // only tenant-db can construct
}
export function contextFromSession(env: Env, session: VerifiedSession): Promise<TenantContext>; // VerifiedSession type from packages/auth (declare interface here; WO-004 implements)
export function contextFromJob(env: Env, jobId: Id<'job'>): Promise<TenantContext>; // reads control.job row
export function staffContext(env: Env, session: VerifiedStaffSession): Promise<StaffContext>; // no tenant until selected

// packages/tenant-db/src/tenantStore.ts
export interface TenantStore {
  readonly tenantId: Id<'ten'>;
  sql<T>(query: TenantSql, params: unknown[]): Promise<T[]>;        // asserts tenant_id on every row read
  run(query: TenantSql, params: unknown[]): Promise<{ changes: number }>;
  batch(stmts: { query: TenantSql; params: unknown[] }[]): Promise<void>;
  blobs: TenantBlobStore;
  vectors: VectorStore;                                              // throws FEATURE_DISABLED unless vectorize_enabled
  durable(name: 'sync_lock' | 'dispatcher' | 'audit_chain', sub?: string): DurableObjectStub;
}
export function tenantStore(ctx: TenantContext): TenantStore;
export type TenantSql = string & { readonly __tenantSql: true };    // created via tsql`...` tag that requires a tenant_id predicate or insert column

// packages/tenant-db/src/blob.ts
export interface TenantBlobStore {
  putRaw(bytes: Uint8Array, contentType: string): Promise<{ key: string; sha256: string }>; // key t/<tenant>/raw/sha256/<hash>
  put(path: `reports/${string}` | `exports/${string}`, bytes: Uint8Array, contentType: string): Promise<string>;
  get(key: string): Promise<Uint8Array | null>; // rejects keys outside t/<tenantId>/
  list(prefix: 'raw/' | 'reports/' | 'exports/'): Promise<string[]>;
  deleteAll(): Promise<number>;                 // used only by lifecycle deletion
}

// packages/tenant-db/src/vector.ts
export interface VectorStore { upsert(items: { id: string; values: number[]; objectType: string; objectId: string }[]): Promise<void>; query(values: number[], topK: number): Promise<{ id: string; score: number }[]>; deleteAll(): Promise<number>; }
export class MemoryVectorStore implements VectorStore { /* per tenant instance */ }
```
Binding resolution: `registry.resolve(env, tenantId)` reads the control `tenant` row and returns `env[row.d1_binding]`; throws `TENANT_UNAVAILABLE` (404 to clients) when status is `deleting`, `deleted` or the binding is missing.

## Steps
1. Implement contexts (sealed construction), registry, gate and stores against Miniflare D1/R2.
2. Implement the `tsql` tag (rejects SELECT/UPDATE/DELETE without `tenant_id = ?` and INSERT without a `tenant_id` column).
3. Implement the mismatch middleware: inspects path, query, JSON body and headers for `tenant_id`, `tenantId`, `x-tenant-id`; if present and different from `ctx.tenantId`, records `tenant_mismatch` via `AuditSink` and continues with the session tenant.
4. Implement `provision-tenant.ts` (prints and, only with `--execute` plus confirmation, runs: create D1 with location hint `enam` and read replication off, or `--jurisdiction eu` when residency is `eu` and flag allows; generate DEK placeholder; insert registry row; append to `infra/tenants/<brand>.<env>.json`) and `gen-wrangler.ts`.
5. Write isolation tests using `ten_demo_a` and `ten_demo_b` with a canary string seeded in B's D1, R2 and vector store.
6. Write ADRs.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/isolation/forged-tenant.test.ts` › `tenant_id=B in path, query, body or header returns only A data`
- [ ] `tests/isolation/forged-tenant.test.ts` › `forged tenant field writes a tenant_mismatch audit event`
- [ ] `tests/isolation/forged-tenant.test.ts` › `B resource id requested from A returns 404`
- [ ] `tests/isolation/canary.test.ts` › `B canary never appears in 1000 A reads across sql, blobs and vectors`
- [ ] `tests/isolation/canary.test.ts` › `vector query from A using B canary embedding returns zero B vectors`
- [ ] `tests/isolation/binding-access.test.ts` › `no code outside tenant-db references storage bindings` (runs `check-binding-access.ts`)
- [ ] `packages/tenant-db/src/tsql.test.ts` › `rejects tenant queries without tenant_id predicate`
- [ ] `packages/tenant-db/src/blob.test.ts` › `rejects keys outside the tenant prefix and path traversal`
- [ ] `packages/tenant-db/src/gate.test.ts` › `deleting tenant blocks all reads`
- [ ] `packages/tenant-db/src/context.test.ts` › `job context resolves tenant from control job row, not the message`
- [ ] `infra/scripts/lib/wranglerCommands.test.ts` › `ca tenant uses enam hint and replication off; eu tenant uses jurisdiction eu`
- [ ] `infra/scripts/gen-wrangler.test.ts` › `generated config contains one d1 binding per registry tenant and no names`

## Security and privacy notes
- Never accept a tenant ID as a function argument from a handler; only contexts.
- Resource names use `tenant_key`, never display names.
- `provision-tenant.ts` refuses `eu` while `allow_eu_tenants=false`.

## Definition of done
Global definition, plus: ADR-0003 to 0006 merged; `docs/runbooks/provision-tenant.md` written (for the Chairman, step by step).

## Report to return
`PREAMBLE.md` §9, plus: the `tsql` rules as implemented; the generated wrangler snippet for the two demo tenants; any place you found it hard to avoid passing a raw tenant ID.
