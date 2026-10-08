import { it, expect } from 'vitest';
import { fixture } from '../packages/test-utils/src/database';
import {
  contextFromSession,
  tenantStore,
  tsql,
  controlStore,
} from '../packages/tenant-db/src/index';
import {
  recordAudit,
  verifyChain,
  validateDetails,
  type AuditRow,
} from '../packages/audit/src/index';
import { createSession } from '../packages/auth/src/index';
import { ingestCsv, type CsvMapping } from '../packages/connectors/src/index';
import {
  createDraft,
  submitDraft,
  editDraft,
  decide,
  release,
} from '../packages/approvals/src/index';
import app from '../workers/api/src/index';
it('authenticated dashboard ignores forged tenant fields and audits mismatch', async () => {
  const f = await fixture();
  try {
    const s = await createSession(f.env, 'usr_demo', 'client', 'ten_demo_a');
    const res = await app.request(
      '/api/connectors?tenant_id=ten_demo_b',
      { headers: { cookie: '__Host-hl_session=' + s.token, 'x-tenant-id': 'ten_demo_b' } },
      f.env,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(
      f.audit.prepare("SELECT action FROM audit_event WHERE action='tenant_mismatch'").get(),
    ).toBeTruthy();
  } finally {
    f.close();
  }
});
it('unauthenticated requests return a safe error envelope with security headers', async () => {
  const response = await app.request('/api/connectors', {}, {});
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
  expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
});
it('state-changing request without csrf token is rejected', async () => {
  const f = await fixture();
  try {
    const s = await createSession(f.env, 'usr_demo', 'client', 'ten_demo_a');
    const response = await app.request(
      '/api/drafts',
      {
        method: 'POST',
        headers: {
          cookie: '__Host-hl_session=' + s.token,
          origin: 'https://app.example.test',
          'content-type': 'application/json',
        },
        body: '{}',
      },
      f.env,
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'CSRF_REJECTED' } });
  } finally {
    f.close();
  }
});
it('appended events form a valid chain and edits fail verification', async () => {
  const f = await fixture();
  try {
    const ctx = await contextFromSession(f.env, f.session);
    for (let n = 0; n < 8; n++) await recordAudit(f.env, ctx, 'data.read', null, { count: n });
    const rows = f.audit
      .prepare('SELECT * FROM audit_event ORDER BY seq')
      .all() as unknown as AuditRow[];
    expect(await verifyChain(rows)).toEqual({ ok: true });
    rows[2]!.action = 'edited';
    expect(await verifyChain(rows)).toEqual({ ok: false, firstBadSeq: 3 });
  } finally {
    f.close();
  }
});
it('concurrent appends to one chain never fork', async () => {
  const f = await fixture();
  try {
    const ctx = await contextFromSession(f.env, f.session);
    await Promise.all(Array.from({ length: 10 }, () => recordAudit(f.env, ctx, 'data.read')));
    expect(
      await verifyChain(
        f.audit.prepare('SELECT * FROM audit_event ORDER BY seq').all() as unknown as AuditRow[],
      ),
    ).toEqual({ ok: true });
  } finally {
    f.close();
  }
});
it.each(['body', 'token', 'email', 'prompt'])('audit rejects detail key %s', (key) =>
  expect(() => validateDetails({ [key]: 'private' })).toThrow('AUDIT_DETAILS_REJECTED'),
);
const mapping: CsvMapping = {
  recordType: 'payment',
  columns: { id: 'source_record_id', when: 'occurred_at', amount: 'amount_minor' },
  currency: 'CAD',
  declaredCount: 1,
};
it('CSV ingest preserves versions, is replay-safe, and stores encrypted projected input', async () => {
  const f = await fixture();
  try {
    const ctx = await contextFromSession(f.env, f.session),
      store = tenantStore(ctx);
    await store.run(
      tsql`INSERT INTO connector(id,tenant_id,kind,provider,manifest_version,display_label,status,origin_group,expected_cadence_s,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      'con_x',
      ctx.tenantId,
      'csv',
      'csv',
      '1',
      'Synthetic',
      'active',
      'con_x',
      3600,
      'usr_demo',
      new Date().toISOString(),
    );
    const csv = 'id,when,amount,email\nrow_a,2026-10-08T00:00:00.000Z,1234,private@example.test';
    await expect(ingestCsv(f.env, ctx, 'con_x', csv, mapping)).rejects.toThrow(
      'DISCLOSURE_REQUIRED',
    );
    await controlStore(f.env).run(
      'INSERT INTO consent(id,tenant_id,purpose,wording_version,wording_sha256,granted_by,granted_at) VALUES(?,?,?,?,?,?,?)',
      'cns_x',
      ctx.tenantId,
      'data_location_disclosure',
      'draft',
      'hash',
      'usr_demo',
      new Date().toISOString(),
    );
    expect(await ingestCsv(f.env, ctx, 'con_x', csv, mapping)).toMatchObject({
      written: 1,
      unchanged: 0,
    });
    expect(await ingestCsv(f.env, ctx, 'con_x', csv, mapping)).toMatchObject({
      written: 0,
      unchanged: 1,
    });
    expect(
      await ingestCsv(f.env, ctx, 'con_x', csv.replace('1234', '2345'), mapping),
    ).toMatchObject({ written: 1 });
    const rows = f.a
      .prepare('SELECT version,is_current,amount_minor FROM source_record ORDER BY version')
      .all();
    expect(rows).toEqual([
      { version: 1, is_current: 0, amount_minor: 1234 },
      { version: 2, is_current: 1, amount_minor: 2345 },
    ]);
    for (const bytes of f.raw.values())
      expect(new TextDecoder().decode(bytes)).not.toContain('private');
    for (const key of await store.blobs.list())
      expect(
        new TextDecoder().decode((await store.blobs.get(key)) ?? new Uint8Array()),
      ).not.toContain('private@example.test');
  } finally {
    f.close();
  }
});
it('draft workflow binds approval to content and releases once', async () => {
  const f = await fixture();
  try {
    const client = await contextFromSession(f.env, f.session),
      founder = await contextFromSession(f.env, {
        ...f.session,
        kind: 'staff',
        roles: ['founder'],
      });
    const data = {
      channel: 'portal_message' as const,
      recipient_label: 'Workspace owner',
      subject: 'Weekly review',
      body: 'Review the current records.',
      template_version_hash: null,
    };
    const draft = await createDraft(f.env, client, data),
      approval = await submitDraft(f.env, client, draft.id);
    await expect(decide(f.env, client, approval.id, 'approved')).rejects.toThrow('FORBIDDEN');
    await expect(release(f.env, founder, draft.id)).rejects.toThrow('NO_APPROVAL');
    await decide(f.env, founder, approval.id, 'approved');
    expect(await release(f.env, founder, draft.id)).toMatchObject({
      status: 'released_manual',
      text: { body: data.body },
    });
    await expect(release(f.env, founder, draft.id)).rejects.toThrow('ALREADY_RELEASED');
    expect(JSON.stringify(f.audit.prepare('SELECT * FROM audit_event').all())).not.toContain(
      data.body,
    );
  } finally {
    f.close();
  }
});
it('post-approval edit supersedes approval and prevents release', async () => {
  const f = await fixture();
  try {
    const ctx = await contextFromSession(f.env, {
        ...f.session,
        kind: 'staff',
        roles: ['founder'],
      }),
      data = {
        channel: 'portal_message' as const,
        recipient_label: 'Owner',
        subject: null,
        body: 'Review the records.',
        template_version_hash: null,
      };
    const d = await createDraft(f.env, ctx, data),
      a = await submitDraft(f.env, ctx, d.id);
    await decide(f.env, ctx, a.id, 'approved');
    await editDraft(f.env, ctx, d.id, { ...data, body: 'Updated review.' });
    await expect(release(f.env, ctx, d.id)).rejects.toThrow('NO_APPROVAL');
    expect(
      f.control.prepare('SELECT status FROM approval_request WHERE id=?').get(a.id)?.status,
    ).toBe('superseded');
  } finally {
    f.close();
  }
});
