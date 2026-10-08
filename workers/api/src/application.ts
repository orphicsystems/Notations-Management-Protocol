import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { AppError, assert, newId, nowIso, sha256 } from '../../../packages/core/src/index';
import { authenticate, authorize, assertCsrf } from '../../../packages/auth/src/index';
import { verifyAccess } from '../../../packages/auth/src/access';
import { recordAudit } from '../../../packages/audit/src/index';
import {
  contextFromSession,
  controlStore,
  tenantStore,
  auditStore,
  tsql,
  type Env,
  type TenantContext,
  type VerifiedSession,
} from '../../../packages/tenant-db/src/index';
import { ingestCsv, mappingSchema } from '../../../packages/connectors/src/index';
import { definitions, computeMetric } from '../../../packages/metrics/src/index';
import { draftInput, type SourceRecord } from '../../../packages/schema/src/index';
import {
  createDraft,
  editDraft,
  submitDraft,
  decide,
  release,
} from '../../../packages/approvals/src/index';
import { meter, usageState } from '../../../packages/usage/src/index';
import { authRoutes } from './auth';
type Bindings = {
  Bindings: Env;
  Variables: { tenant: TenantContext; session: VerifiedSession; requestId: string };
};
export function createApplication(worker: 'api' | 'console') {
  const app = new Hono<Bindings>(),
    prefix = worker === 'api' ? '/api' : '/staff';
  app.use('*', async (c, next) => {
    c.set('requestId', newId('req'));
    await next();
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    );
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', 'no-store');
  });
  app.use(
    '*',
    bodyLimit({
      maxSize: 11 * 1024 * 1024,
      onError: (c) =>
        c.json(
          {
            error: {
              code: 'UPLOAD_TOO_LARGE',
              message: 'Request is too large.',
              request_id: c.get('requestId'),
            },
          },
          413,
        ),
    }),
  );
  app.onError((error, c) => {
    const status =
      error instanceof AppError ? error.status : error instanceof z.ZodError ? 422 : 500;
    const code =
      error instanceof AppError
        ? error.code
        : error instanceof z.ZodError
          ? 'INVALID_INPUT'
          : 'INTERNAL_ERROR';
    return c.json(
      { error: { code, message: code, request_id: c.get('requestId') } },
      status as 400,
    );
  });
  app.notFound((c) =>
    c.json(
      { error: { code: 'NOT_FOUND', message: 'Not found.', request_id: c.get('requestId') } },
      404,
    ),
  );
  app.get('/health', (c) => c.json({ ok: true, worker, version: '0.1.0' }));
  if (worker === 'api') app.route('/api/auth', authRoutes);
  app.use(prefix + '/*', async (c, next) => {
    const session = await authenticate(c.env, c.req.raw);
    if (worker === 'console') {
      assert(session.kind === 'staff', 'UNAUTHENTICATED', 401);
      assert(
        (await verifyAccess(c.env, c.req.raw)) === session.access_subject,
        'UNAUTHENTICATED',
        401,
      );
    } else assert(session.kind === 'client', 'UNAUTHENTICATED', 401);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method))
      await assertCsrf(c.req.raw, session, c.env.APP_ORIGIN ?? '');
    const ctx = await contextFromSession(c.env, session, c.get('requestId'));
    c.set('session', ctx.actor);
    c.set('tenant', ctx);
    const url = new URL(c.req.url),
      claims = [
        url.searchParams.get('tenant_id'),
        url.searchParams.get('tenantId'),
        c.req.header('x-tenant-id'),
      ];
    if (
      c.req.header('content-type')?.includes('application/json') &&
      !['GET', 'HEAD'].includes(c.req.method)
    ) {
      const body = (await c.req.raw.clone().json()) as Record<string, unknown>;
      claims.push(
        typeof body.tenant_id === 'string' ? body.tenant_id : null,
        typeof body.tenantId === 'string' ? body.tenantId : null,
      );
    }
    if (claims.some((id) => id && id !== ctx.tenantId))
      await recordAudit(c.env, ctx, 'tenant_mismatch', null, {}, 'refused');
    if (c.req.method === 'GET') await recordAudit(c.env, ctx, 'data.read', null, {});
    await next();
  });
  app.get(prefix + '/session', (c) => {
    const ctx = c.get('tenant');
    return c.json({
      userId: ctx.actor.user_id,
      roles: ctx.actor.roles,
      tenant: {
        id: ctx.tenantId,
        timezone: ctx.tenant.timezone,
        tier: ctx.tenant.tier,
        status: ctx.tenant.status,
      },
      stepUpAt: ctx.actor.step_up_at,
    });
  });
  app.get(prefix + '/connectors', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'dashboard.read');
    return c.json(
      await tenantStore(ctx).sql(
        tsql`SELECT tenant_id,id,kind,provider,display_label,status,created_at FROM connector WHERE tenant_id=? ORDER BY created_at DESC`,
        ctx.tenantId,
      ),
    );
  });
  app.post(prefix + '/connectors/csv', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'connector.manage');
    const { label } = z.object({ label: z.string().min(1).max(80) }).parse(await c.req.json());
    assert(
      await controlStore(c.env).first(
        "SELECT id FROM consent WHERE tenant_id=? AND purpose='data_location_disclosure' AND withdrawn_at IS NULL",
        ctx.tenantId,
      ),
      'DISCLOSURE_REQUIRED',
      409,
    );
    const id = newId('con');
    await recordAudit(c.env, ctx, 'connector.create_requested', id);
    await tenantStore(ctx).run(
      tsql`INSERT INTO connector(id,tenant_id,kind,provider,manifest_version,display_label,status,origin_group,expected_cadence_s,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      ctx.tenantId,
      'csv',
      'csv',
      '1',
      label,
      'active',
      id,
      3600,
      ctx.actor.user_id,
      nowIso(),
    );
    await recordAudit(c.env, ctx, 'connector.created', id);
    return c.json({ id }, 201);
  });
  app.post(prefix + '/connectors/csv/upload', async (c) => {
    const body = z
        .object({ connectorId: z.string(), csv: z.string(), mapping: mappingSchema })
        .parse(await c.req.json()),
      ctx = c.get('tenant');
    const result = await ingestCsv(c.env, ctx, body.connectorId, body.csv, body.mapping);
    await meter(c.env, ctx.tenantId, 'sync_runs', 1, result.batchId);
    return c.json(result, 201);
  });
  app.get(prefix + '/consents', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'dashboard.read');
    return c.json(
      await controlStore(c.env).all(
        'SELECT id,purpose,wording_version,granted_at,withdrawn_at FROM consent WHERE tenant_id=?',
        ctx.tenantId,
      ),
    );
  });
  app.post(prefix + '/consents', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'consent.manage');
    z.object({ purpose: z.literal('data_location_disclosure'), accepted: z.literal(true) }).parse(
      await c.req.json(),
    );
    // Draft disclosure is restricted to local synthetic testing until counsel supplies approved wording.
    assert(c.env.ENVIRONMENT === 'local', 'DISCLOSURE_WORDING_PENDING', 409);
    const id = newId('cns');
    await recordAudit(c.env, ctx, 'consent.grant_requested', id);
    await controlStore(c.env).run(
      'INSERT INTO consent(id,tenant_id,purpose,wording_version,wording_sha256,granted_by,granted_at) VALUES(?,?,?,?,?,?,?)',
      id,
      ctx.tenantId,
      'data_location_disclosure',
      'draft-local-v1',
      await sha256('draft-local-v1'),
      ctx.actor.user_id,
      nowIso(),
    );
    await recordAudit(c.env, ctx, 'consent.granted', id);
    return c.json({ id }, 201);
  });
  app.get(prefix + '/metrics', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'dashboard.read');
    const store = tenantStore(ctx);
    const records = await store.sql<SourceRecord>(
      tsql`SELECT * FROM source_record WHERE tenant_id=? AND is_current=1`,
      ctx.tenantId,
    );
    const connectors = await store.sql<{ tenant_id: string; id: string }>(
      tsql`SELECT tenant_id,id FROM connector WHERE tenant_id=? AND status='active'`,
      ctx.tenantId,
    );
    const runs = await store.sql<{
      tenant_id: string;
      connector_id: string;
      records_expected: number | null;
      records_received: number;
      records_quarantined: number;
      status: string;
    }>(tsql`SELECT * FROM sync_run WHERE tenant_id=? ORDER BY finished_at DESC`, ctx.tenantId);
    const latest = [...new Map([...runs].reverse().map((r) => [r.connector_id, r])).values()];
    const from = new Date(Date.now() - 30 * 86400000).toISOString(),
      to = nowIso();
    const expected = {
      sources: connectors.length,
      reporting: latest.filter((r) => r.status === 'ok' || r.status === 'partial').length,
      records:
        latest.length && latest.every((r) => r.records_expected !== null)
          ? latest.reduce((n, r) => n + (r.records_expected ?? 0), 0)
          : null,
      quarantined: latest.reduce((n, r) => n + r.records_quarantined, 0),
    };
    const values = await Promise.all(
      definitions.map(
        async (d) => (await computeMetric(d.id, records, 'CAD', expected, from, to)).envelope,
      ),
    );
    return c.json({ period: { from, to, label: 'Last 30 days' }, metrics: values });
  });
  app.get(prefix + '/drafts', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'draft.create');
    return c.json(
      await tenantStore(ctx).sql(
        tsql`SELECT * FROM outbound_draft WHERE tenant_id=? ORDER BY created_at DESC`,
        ctx.tenantId,
      ),
    );
  });
  app.post(prefix + '/drafts', async (c) =>
    c.json(await createDraft(c.env, c.get('tenant'), draftInput.parse(await c.req.json())), 201),
  );
  app.put(prefix + '/drafts/:id', async (c) => {
    await editDraft(
      c.env,
      c.get('tenant'),
      c.req.param('id')!,
      draftInput.parse(await c.req.json()),
    );
    return c.json({ ok: true });
  });
  app.post(prefix + '/drafts/:id/submit', async (c) =>
    c.json(await submitDraft(c.env, c.get('tenant'), c.req.param('id')!)),
  );
  app.get(prefix + '/decisions', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'dashboard.read');
    return c.json(
      await tenantStore(ctx).sql(
        tsql`SELECT * FROM decision_item WHERE tenant_id=? ORDER BY created_at DESC LIMIT 100`,
        ctx.tenantId,
      ),
    );
  });
  app.post(prefix + '/decisions/:id/actions', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'decision.act');
    const { action } = z
      .object({ action: z.enum(['acted', 'dismissed', 'source_confirmed']) })
      .parse(await c.req.json());
    const store = tenantStore(ctx),
      item = (
        await store.sql<{ tenant_id: string; inputs_json: string }>(
          tsql`SELECT * FROM decision_item WHERE tenant_id=? AND id=?`,
          ctx.tenantId,
          c.req.param('id')!,
        )
      )[0];
    assert(item, 'NOT_FOUND', 404);
    await recordAudit(c.env, ctx, 'decision.action_requested', c.req.param('id')!);
    await store.run(
      tsql`INSERT INTO decision_action(id,tenant_id,decision_id,action,actor_id,on_behalf,created_at) VALUES(?,?,?,?,?,?,?)`,
      newId('dact'),
      ctx.tenantId,
      c.req.param('id')!,
      action,
      ctx.actor.user_id,
      ctx.actor.kind === 'staff' ? 1 : 0,
      nowIso(),
    );
    return c.json({ ok: true });
  });
  app.get(prefix + '/reports', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'dashboard.read');
    return c.json(
      await tenantStore(ctx).sql(
        tsql`SELECT tenant_id,id,version,sections_json,created_at FROM review_report WHERE tenant_id=? AND status='released' ORDER BY created_at DESC`,
        ctx.tenantId,
      ),
    );
  });
  app.get(prefix + '/usage', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'dashboard.read');
    const total = await controlStore(c.env).first<{ used: number }>(
      'SELECT COALESCE(SUM(credits),0) AS used FROM usage_event WHERE tenant_id=? AND created_at>=?',
      ctx.tenantId,
      new Date(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1).toISOString(),
    );
    return c.json(usageState(ctx.tenant.tier ?? 'core', total?.used ?? 0));
  });
  app.get(prefix + '/audit', async (c) => {
    const ctx = c.get('tenant');
    authorize(ctx, 'audit.read');
    return c.json(await auditStore(c.env).all(ctx.tenantId));
  });
  if (worker === 'console') {
    app.get('/staff/approvals', async (c) => {
      const ctx = c.get('tenant');
      authorize(ctx, 'approval.decide');
      return c.json(
        await controlStore(c.env).all(
          'SELECT * FROM approval_request WHERE tenant_id=? ORDER BY requested_at DESC',
          ctx.tenantId,
        ),
      );
    });
    app.post('/staff/approvals/:id/decide', async (c) => {
      const { decision } = z
        .object({ decision: z.enum(['approved', 'rejected']) })
        .parse(await c.req.json());
      await decide(c.env, c.get('tenant'), c.req.param('id')!, decision);
      return c.json({ ok: true });
    });
    app.post('/staff/drafts/:id/release', async (c) =>
      c.json(await release(c.env, c.get('tenant'), c.req.param('id')!)),
    );
  }
  return app;
}
