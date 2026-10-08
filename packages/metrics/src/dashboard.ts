import { definition, definitions, computeMetric } from './index';
import type { SourceRecord } from '../../schema/src/index';
import { tenantStore, tsql, type TenantContext } from '../../tenant-db/src/index';
import { nowIso } from '../../core/src/index';
export async function readDashboard(ctx: TenantContext) {
  const store = tenantStore(ctx);
  const config = (
    await store.sql<{ tenant_id: string; money_metric_id: string; currency: string }>(
      tsql`SELECT tenant_id,money_metric_id,currency FROM dashboard_config WHERE tenant_id=? ORDER BY updated_at DESC LIMIT 1`,
      ctx.tenantId,
    )
  )[0];
  const currency = config?.currency ?? 'CAD',
    moneyMetric = config?.money_metric_id ?? 'revenue_collected';
  definition(moneyMetric);
  const connectors = await store.sql<{ tenant_id: string; id: string }>(
    tsql`SELECT tenant_id,id FROM connector WHERE tenant_id=? AND status='active'`,
    ctx.tenantId,
  );
  const active = new Set(connectors.map((c) => c.id));
  const records = (
    await store.sql<SourceRecord>(
      tsql`SELECT * FROM source_record WHERE tenant_id=? AND is_current=1`,
      ctx.tenantId,
    )
  ).filter((r) => active.has(r.connector_id));
  const runs = await store.sql<{
    tenant_id: string;
    connector_id: string;
    records_expected: number | null;
    records_quarantined: number;
    status: string;
  }>(
    tsql`SELECT tenant_id,connector_id,records_expected,records_quarantined,status FROM sync_run WHERE tenant_id=? ORDER BY finished_at DESC,id DESC`,
    ctx.tenantId,
  );
  const latest = new Map<string, (typeof runs)[number]>();
  for (const run of runs)
    if (active.has(run.connector_id) && !latest.has(run.connector_id))
      latest.set(run.connector_id, run);
  const values = [...latest.values()];
  const expected = {
    sources: connectors.length,
    reporting: values.filter((r) => ['ok', 'partial'].includes(r.status)).length,
    records:
      values.length && values.every((r) => r.records_expected !== null)
        ? values.reduce((n, r) => n + (r.records_expected ?? 0), 0)
        : null,
    quarantined: values.reduce((n, r) => n + r.records_quarantined, 0),
  };
  const from = new Date(Date.now() - 30 * 86400000).toISOString(),
    to = nowIso();
  const metrics = await Promise.all(
    definitions.map(
      async (d) => (await computeMetric(d.id, records, currency, expected, from, to)).envelope,
    ),
  );
  metrics.sort((a, b) => (a.metric_id === moneyMetric ? -1 : b.metric_id === moneyMetric ? 1 : 0));
  return {
    period: { from, to, label: 'Last 30 days' },
    metrics,
    source_ids: connectors.map((c) => c.id).sort(),
  };
}
