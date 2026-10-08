import { definition } from '../../metrics/src/index';
import { tenantStore, tsql, type TenantContext } from '../../tenant-db/src/index';
import type { EntityKind, ResolvedIds } from './define';
import { ToolFailure } from './errors';
export async function resolveIds(
  ctx: TenantContext,
  params: Readonly<Record<string, EntityKind>>,
  input: Record<string, unknown>,
): Promise<ResolvedIds> {
  const store = tenantStore(ctx),
    out: ResolvedIds = {};
  for (const [parameter, kind] of Object.entries(params)) {
    const id = input[parameter];
    if (id === undefined) continue;
    if (typeof id !== 'string') throw new ToolFailure('INVALID_INPUT');
    if (kind === 'metric') {
      out[parameter] = { ...definition(id) };
      continue;
    }
    const sql = {
      metric_value: tsql`SELECT tenant_id,id,metric_id,metric_version FROM metric_value WHERE tenant_id=? AND id=?`,
      decision: tsql`SELECT tenant_id,id,metric_id FROM decision_item WHERE tenant_id=? AND id=?`,
      connector: tsql`SELECT tenant_id,id,kind,status FROM connector WHERE tenant_id=? AND id=?`,
      presence_audit: tsql`SELECT tenant_id,id,status FROM presence_audit WHERE tenant_id=? AND id=?`,
      draft: tsql`SELECT tenant_id,id,status FROM outbound_draft WHERE tenant_id=? AND id=?`,
    }[kind];
    const found = (
      await store.sql<{ tenant_id: string; [key: string]: unknown }>(sql, ctx.tenantId, id)
    )[0];
    if (!found) throw new ToolFailure('UNKNOWN_ID');
    out[parameter] = found;
  }
  return out;
}
