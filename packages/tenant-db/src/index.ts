import { AppError, assert, newId, nowIso, sha256 } from '../../core/src/index';
import { decrypt, encrypt, importKey, unwrapDek } from '../../vault/src/index';
import type { Role } from '../../schema/src/index';
import type { LimitRule, RateLimitBinding } from './rate-limit';
export interface Env {
  BRAND: 'hushline' | 'creator';
  ENVIRONMENT: 'local' | 'staging' | 'production';
  CONTROL_DB: D1Database;
  AUDIT_DB: D1Database;
  TENANT_R2: R2Bucket;
  BRIEF_DB?: D1Database;
  VAULT_KEK_V1: string;
  ACCESS_AUD?: string;
  ACCESS_TEAM_DOMAIN?: string;
  APP_ORIGIN?: string;
  [key: string]: unknown;
}
export interface TenantRow {
  id: string;
  tenant_key: string;
  brand: string;
  status: string;
  d1_binding: string;
  timezone: string;
  tier: 'core' | 'operator' | 'command' | 'partner' | null;
  wrapped_dek: ArrayBuffer | null;
  dek_kek_version: number;
  pia_status: string;
  niche_id: string | null;
}
export interface VerifiedSession {
  id: string;
  user_id: string;
  kind: 'client' | 'staff';
  active_tenant_id: string | null;
  roles: Role[];
  step_up_at: string | null;
  csrf_secret_hash: string;
  access_subject: string | null;
}
const seal = Symbol('tenant-context');
export interface TenantContext {
  readonly tenantId: string;
  readonly tenant: TenantRow;
  readonly actor: VerifiedSession;
  readonly requestId: string;
  readonly [seal]: true;
}
const environments = new WeakMap<TenantContext, Env>();
export function controlStore(env: Env) {
  return {
    all: async <T>(sql: string, ...params: unknown[]) =>
      (
        await env.CONTROL_DB.prepare(sql)
          .bind(...params)
          .all<T>()
      ).results,
    first: <T>(sql: string, ...params: unknown[]) =>
      env.CONTROL_DB.prepare(sql)
        .bind(...params)
        .first<T>(),
    run: (sql: string, ...params: unknown[]) =>
      env.CONTROL_DB.prepare(sql)
        .bind(...params)
        .run(),
    batch: (stmts: { sql: string; params: unknown[] }[]) =>
      env.CONTROL_DB.batch(stmts.map((s) => env.CONTROL_DB.prepare(s.sql).bind(...s.params))),
  };
}
export async function contextFromSession(
  env: Env,
  session: VerifiedSession,
  requestId = newId('req'),
): Promise<TenantContext> {
  assert(session.active_tenant_id, 'NOT_FOUND', 404);
  const control = controlStore(env);
  const tenant = await control.first<TenantRow>(
    'SELECT * FROM tenant WHERE id=? AND brand=?',
    session.active_tenant_id,
    env.BRAND,
  );
  assert(tenant && ['active', 'review', 'onboarding'].includes(tenant.status), 'NOT_FOUND', 404);
  if (session.kind === 'client') {
    const membership = await control.first<{ role: Role }>(
      'SELECT role FROM membership WHERE user_id=? AND tenant_id=? AND revoked_at IS NULL',
      session.user_id,
      tenant.id,
    );
    assert(membership, 'NOT_FOUND', 404);
    session = { ...session, roles: [membership.role] };
  } else if (!session.roles.includes('founder')) {
    const assigned =
      session.roles.includes('operator') &&
      (await control.first(
        'SELECT id FROM staff_assignment WHERE user_id=? AND tenant_id=? AND revoked_at IS NULL',
        session.user_id,
        tenant.id,
      ));
    const glass =
      session.roles.includes('admin') &&
      (await control.first(
        'SELECT id FROM break_glass WHERE admin_user_id=? AND tenant_id=? AND starts_at<=? AND ends_at>?',
        session.user_id,
        tenant.id,
        nowIso(),
        nowIso(),
      ));
    assert(assigned || glass, 'NOT_FOUND', 404);
  }
  assert(env[tenant.d1_binding], 'NOT_FOUND', 404);
  const ctx: TenantContext = Object.freeze({
    tenantId: tenant.id,
    tenant,
    actor: session,
    requestId,
    [seal]: true as const,
  });
  environments.set(ctx, env);
  return ctx;
}
export function environmentFromContext(ctx: TenantContext): Env {
  const env = environments.get(ctx);
  assert(env && ctx[seal], 'INVALID_CONTEXT', 401);
  return env;
}
export async function consumeToolLimits(ctx: TenantContext, rules: LimitRule[]) {
  const env = environmentFromContext(ctx),
    binding = env.RATE_LIMITER as RateLimitBinding | undefined;
  assert(binding && typeof binding.getByName === 'function', 'LIMITER_UNAVAILABLE', 503);
  return binding.getByName(await sha256(env.BRAND + ':' + ctx.tenantId)).consume(rules);
}
export async function featureEnabled(env: Env, key: string, tenantId?: string) {
  const row = tenantId
    ? await controlStore(env).first<{ value_json: string }>(
        'SELECT value_json FROM tenant_feature_flag WHERE tenant_id=? AND key=?',
        tenantId,
        key,
      )
    : await controlStore(env).first<{ value_json: string }>(
        'SELECT value_json FROM feature_flag WHERE key=?',
        key,
      );
  return row?.value_json === 'true';
}
export type TenantSql = string & { readonly __tenantSql: true };
export function tsql(parts: TemplateStringsArray): TenantSql {
  assert(parts.length === 1, 'DYNAMIC_SQL_FORBIDDEN');
  const text = parts[0] ?? '';
  assert(!text.includes(';'), 'MULTI_STATEMENT_FORBIDDEN');
  assert(
    /^\s*INSERT\b/i.test(text)
      ? /\([^)]*\btenant_id\b/i.test(text)
      : /\btenant_id\s*=\s*\?/i.test(text),
    'TENANT_PREDICATE_REQUIRED',
  );
  return text as TenantSql;
}
export function tenantStore(ctx: TenantContext) {
  const env = environments.get(ctx);
  assert(env && ctx[seal], 'INVALID_CONTEXT', 401);
  const db = env[ctx.tenant.d1_binding] as D1Database;
  const prefix = `t/${ctx.tenantId}/`;
  const key = async () => {
    assert(ctx.tenant.dek_kek_version === 1, 'KEY_VERSION_UNAVAILABLE', 503);
    const kek = await importKey(Uint8Array.from(atob(env.VAULT_KEK_V1), (c) => c.charCodeAt(0)));
    return unwrapDek(
      kek,
      ctx.tenant.wrapped_dek ? new Uint8Array(ctx.tenant.wrapped_dek) : null,
      ctx.tenantId,
    );
  };
  const validate = (p: string) =>
    assert(
      p.startsWith(prefix) &&
        !/[\\%]/.test(p) &&
        !p.split('/').some((x) => x === '.' || x === '..'),
      'NOT_FOUND',
      404,
    );
  return {
    tenantId: ctx.tenantId,
    async sql<T extends { tenant_id: string }>(sql: TenantSql, ...params: unknown[]): Promise<T[]> {
      const rows = (
        await db
          .prepare(sql)
          .bind(...params)
          .all<T>()
      ).results;
      if (rows.some((r) => r.tenant_id !== ctx.tenantId)) {
        await controlStore(env).run(
          'INSERT INTO incident(id,tenant_id,category,description_code,opened_at,retention_until) VALUES(?,?,?,?,?,?)',
          newId('inc'),
          ctx.tenantId,
          'cross_tenant_hit',
          'TENANT_ASSERTION_FAILED',
          nowIso(),
          new Date(Date.now() + 731 * 86400000).toISOString(),
        );
        throw new AppError('TENANT_ASSERTION_FAILED', 500);
      }
      return rows;
    },
    run: (sql: TenantSql, ...params: unknown[]) =>
      db
        .prepare(sql)
        .bind(...params)
        .run(),
    batch: (stmts: { sql: TenantSql; params: unknown[] }[]) =>
      db.batch(stmts.map((s) => db.prepare(s.sql).bind(...s.params))),
    blobs: {
      async putRaw(bytes: Uint8Array) {
        const hash = await sha256(bytes);
        const objectKey = `${prefix}raw/sha256/${hash}`;
        await env.TENANT_R2.put(objectKey, await encrypt(await key(), bytes, objectKey));
        return { key: objectKey, sha256: hash };
      },
      async put(p: `reports/${string}` | `exports/${string}`, bytes: Uint8Array) {
        const objectKey = prefix + p;
        validate(objectKey);
        await env.TENANT_R2.put(objectKey, await encrypt(await key(), bytes, objectKey));
        return objectKey;
      },
      async get(objectKey: string) {
        validate(objectKey);
        const object = await env.TENANT_R2.get(objectKey);
        return object
          ? decrypt(await key(), new Uint8Array(await object.arrayBuffer()), objectKey)
          : null;
      },
      async list() {
        const keys: string[] = [];
        let cursor: string | undefined;
        do {
          const result = await env.TENANT_R2.list({ prefix, ...(cursor ? { cursor } : {}) });
          keys.push(...result.objects.map((o) => o.key));
          cursor = result.truncated ? result.cursor : undefined;
        } while (cursor);
        return keys;
      },
    },
  };
}
export function auditStore(env: Env) {
  return {
    all: async <T>(chain: string) =>
      (
        await env.AUDIT_DB.prepare('SELECT * FROM audit_event WHERE chain_id=? ORDER BY seq')
          .bind(chain)
          .all<T>()
      ).results,
    head: (chain: string) =>
      env.AUDIT_DB.prepare(
        'SELECT seq,hash FROM audit_event WHERE chain_id=? ORDER BY seq DESC LIMIT 1',
      )
        .bind(chain)
        .first<{ seq: number; hash: string }>(),
    append: (values: unknown[]) =>
      env.AUDIT_DB.prepare(
        'INSERT INTO audit_event(id,chain_id,seq,actor_id,action,object_id,outcome,request_id,details_json,occurred_at,prev_hash,hash) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      )
        .bind(...values)
        .run(),
  };
}
export async function releasedBriefExists(env: Env, nicheId: string): Promise<boolean> {
  if (env.BRAND !== 'hushline' || !env.BRIEF_DB) return false;
  return Boolean(
    await env.BRIEF_DB.prepare(
      "SELECT id FROM brief WHERE niche_id=? AND status='released' AND released_at IS NOT NULL LIMIT 1",
    )
      .bind(nicheId)
      .first(),
  );
}
export function briefStore(env: Env) {
  assert(env.BRIEF_DB, 'FEATURE_DISABLED', 409);
  const db = env.BRIEF_DB;
  return {
    all: async <T>(sql: string, ...params: unknown[]) =>
      (
        await db
          .prepare(sql)
          .bind(...params)
          .all<T>()
      ).results,
  };
}
