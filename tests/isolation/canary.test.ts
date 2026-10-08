import { it, expect } from 'vitest';
import { fixture } from '../../packages/test-utils/src/database';
import { contextFromSession, tenantStore, tsql } from '../../packages/tenant-db/src/index';
it('B canary never appears in 1000 A reads across sql and encrypted blobs', async () => {
  const f = await fixture();
  try {
    f.b
      .prepare(
        'INSERT INTO tool_invocation(id,tenant_id,tool_name,tool_version,actor_id,input_sha256,outcome,created_at) VALUES(?,?,?,?,?,?,?,?)',
      )
      .run('tool_canary', 'ten_demo_b', 'B_CANARY', '1', 'usr_demo', 'hash', 'ok', '2026-10-08');
    f.raw.set('t/ten_demo_b/raw/sha256/canary', new TextEncoder().encode('B_CANARY'));
    const ctx = await contextFromSession(f.env, f.session),
      store = tenantStore(ctx);
    for (let n = 0; n < 1000; n++) {
      expect(
        await store.sql(tsql`SELECT * FROM tool_invocation WHERE tenant_id=?`, ctx.tenantId),
      ).toEqual([]);
      expect(await store.blobs.list()).toEqual([]);
    }
  } finally {
    f.close();
  }
});
it('B resource id requested from A returns no rows', async () => {
  const f = await fixture();
  try {
    const ctx = await contextFromSession(f.env, f.session);
    expect(
      await tenantStore(ctx).sql(
        tsql`SELECT * FROM source_record WHERE tenant_id=? AND id=?`,
        ctx.tenantId,
        'rec_b',
      ),
    ).toEqual([]);
  } finally {
    f.close();
  }
});
it('rejects keys outside the tenant prefix and path traversal', async () => {
  const f = await fixture();
  try {
    const store = tenantStore(await contextFromSession(f.env, f.session));
    for (const key of [
      't/ten_demo_b/x',
      't/ten_demo_a/../x',
      't/ten_demo_a/%2e%2e/x',
      't/ten_demo_a/\\x',
    ])
      await expect(store.blobs.get(key)).rejects.toThrow('NOT_FOUND');
  } finally {
    f.close();
  }
});
it('deleting tenant blocks all reads', async () => {
  const f = await fixture();
  try {
    f.control.prepare("UPDATE tenant SET status='deleting' WHERE id=?").run('ten_demo_a');
    await expect(contextFromSession(f.env, f.session)).rejects.toThrow('NOT_FOUND');
  } finally {
    f.close();
  }
});
it('client cannot switch to a tenant without membership', async () => {
  const f = await fixture();
  try {
    await expect(
      contextFromSession(f.env, { ...f.session, active_tenant_id: 'ten_demo_b' }),
    ).rejects.toThrow('NOT_FOUND');
  } finally {
    f.close();
  }
});
it('admin without break-glass cannot read tenant data', async () => {
  const f = await fixture();
  try {
    await expect(
      contextFromSession(f.env, { ...f.session, kind: 'staff', roles: ['admin'] }),
    ).rejects.toThrow('NOT_FOUND');
  } finally {
    f.close();
  }
});
it('unassigned operator gets 404 on tenant selection', async () => {
  const f = await fixture();
  try {
    await expect(
      contextFromSession(f.env, { ...f.session, kind: 'staff', roles: ['operator'] }),
    ).rejects.toThrow('NOT_FOUND');
  } finally {
    f.close();
  }
});
it('cross-brand tenant is not resolved', async () => {
  const f = await fixture();
  try {
    await expect(contextFromSession({ ...f.env, BRAND: 'creator' }, f.session)).rejects.toThrow(
      'NOT_FOUND',
    );
  } finally {
    f.close();
  }
});
it('rejects tenant queries without tenant_id predicate', () => {
  expect(() => tsql`SELECT * FROM source_record`).toThrow('TENANT_PREDICATE_REQUIRED');
  expect(
    () => tsql`SELECT * FROM source_record WHERE tenant_id=?; DROP TABLE source_record`,
  ).toThrow('MULTI_STATEMENT_FORBIDDEN');
});
it('tenant assertion failure opens a cross_tenant_hit incident', async () => {
  const f = await fixture();
  try {
    f.a
      .prepare(
        'INSERT INTO tool_invocation(id,tenant_id,tool_name,tool_version,actor_id,input_sha256,outcome,created_at) VALUES(?,?,?,?,?,?,?,?)',
      )
      .run('tool_corrupt', 'ten_demo_b', 'x', '1', 'usr_demo', 'hash', 'ok', '2026-10-08');
    const store = tenantStore(await contextFromSession(f.env, f.session));
    await expect(
      store.sql(tsql`SELECT * FROM tool_invocation WHERE tenant_id=?`, 'ten_demo_b'),
    ).rejects.toThrow('TENANT_ASSERTION_FAILED');
    expect(f.control.prepare('SELECT category FROM incident').get()).toEqual(
      expect.objectContaining({ category: 'cross_tenant_hit' }),
    );
  } finally {
    f.close();
  }
});
