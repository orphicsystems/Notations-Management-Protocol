import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { syntheticRateLimiter } from './rate-limiter';
import { resolve } from 'node:path';
import { importKey, generateWrappedDek } from '../../vault/src/index';
import type { Env, VerifiedSession } from '../../tenant-db/src/index';
class Statement {
  params: SQLInputValue[] = [];
  constructor(
    private db: DatabaseSync,
    private text: string,
  ) {}
  bind(...values: unknown[]) {
    this.params = values.map((v) => (Array.isArray(v) ? new Uint8Array(v) : (v as SQLInputValue)));
    return this;
  }
  async all<T>() {
    return {
      results: this.db.prepare(this.text).all(...this.params) as T[],
      success: true,
      meta: {},
    };
  }
  async first<T>() {
    return (this.db.prepare(this.text).get(...this.params) as T) ?? null;
  }
  async run() {
    const r = this.db.prepare(this.text).run(...this.params);
    return { success: true, results: [], meta: { changes: Number(r.changes) } };
  }
}
export function database(target: string) {
  const sql = new DatabaseSync(':memory:');
  for (const file of readdirSync(resolve('infra/migrations/' + target))
    .filter((n) => n.endsWith('.sql'))
    .sort())
    sql.exec(readFileSync(resolve('infra/migrations/' + target + '/' + file), 'utf8'));
  const adapter = {
    prepare: (s: string) => new Statement(sql, s),
    batch: async (stmts: Statement[]) => {
      sql.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sql.exec('COMMIT');
        return out;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return { sql, binding: adapter as unknown as D1Database };
}
export async function fixture() {
  const control = database('control'),
    audit = database('audit'),
    a = database('tenant'),
    b = database('tenant');
  const limiter = syntheticRateLimiter();
  const raw = new Map<string, Uint8Array>();
  const r2 = {
    put: async (k: string, v: Uint8Array) => {
      raw.set(k, new Uint8Array(v));
    },
    get: async (k: string) => {
      const v = raw.get(k);
      return v ? { arrayBuffer: async () => v.buffer } : null;
    },
    list: async ({ prefix }: { prefix: string }) => ({
      objects: [...raw.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })),
      truncated: false,
    }),
  };
  const kekBytes = crypto.getRandomValues(new Uint8Array(32)),
    kek = await importKey(kekBytes),
    env = {
      BRAND: 'hushline',
      ENVIRONMENT: 'local',
      CONTROL_DB: control.binding,
      AUDIT_DB: audit.binding,
      TDB_A: a.binding,
      TDB_B: b.binding,
      TENANT_R2: r2,
      RATE_LIMITER: limiter.binding,
      VAULT_KEK_V1: btoa(String.fromCharCode(...kekBytes)),
      APP_ORIGIN: 'https://app.example.test',
    } as unknown as Env;
  for (const [id, binding] of [
    ['ten_demo_a', 'TDB_A'],
    ['ten_demo_b', 'TDB_B'],
  ]) {
    const wrapped = await generateWrappedDek(kek, id!);
    control.sql
      .prepare(
        'INSERT INTO tenant(id,tenant_key,brand,display_name,segment,tier,status,residency,timezone,d1_binding,wrapped_dek,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
      )
      .run(
        id!,
        id!,
        'hushline',
        'Synthetic workspace',
        'business_coach',
        'operator',
        'active',
        'ca',
        'America/Toronto',
        binding!,
        wrapped.wrapped,
        new Date().toISOString(),
        new Date().toISOString(),
      );
  }
  control.sql
    .prepare('INSERT INTO user(id,brand,kind,display_label,created_at) VALUES(?,?,?,?,?)')
    .run('usr_demo', 'hushline', 'client', 'Synthetic member', new Date().toISOString());
  control.sql
    .prepare('INSERT INTO membership(id,user_id,tenant_id,role,created_at) VALUES(?,?,?,?,?)')
    .run('mem_demo', 'usr_demo', 'ten_demo_a', 'client_owner', new Date().toISOString());
  const session: VerifiedSession = {
    id: 'ses_demo',
    user_id: 'usr_demo',
    kind: 'client',
    active_tenant_id: 'ten_demo_a',
    roles: ['client_owner'],
    step_up_at: new Date().toISOString(),
    csrf_secret_hash: '',
    access_subject: null,
  };
  return {
    env,
    control: control.sql,
    a: a.sql,
    b: b.sql,
    audit: audit.sql,
    raw,
    limiter,
    session,
    close: () => {
      for (const db of [control.sql, audit.sql, a.sql, b.sql]) db.close();
    },
  };
}
