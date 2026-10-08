import { assert, newId, nowIso } from '../../core/src/index';
import { tierPolicy, type Tier } from '../../schema/src/index';
import { controlStore, type Env } from '../../tenant-db/src/index';
// ASSUMED Q-5: one credit per completed unit until measured rates are reviewed.
export const creditRates = {
  version: 1,
  sync_runs: 1,
  metric_recomputes: 1,
  presence_audit_pages: 1,
  report_renders: 1,
  agent_actions: 1,
  export_jobs: 1,
  briefs_issued: 1,
} as const;
export async function meter(
  env: Env,
  tenantId: string,
  meterName: keyof Omit<typeof creditRates, 'version'>,
  qty: number,
  sourceRef: string,
) {
  assert(Number.isSafeInteger(qty) && qty >= 0, 'INVALID_QUANTITY');
  await controlStore(env).run(
    'INSERT OR IGNORE INTO usage_event(id,tenant_id,meter,qty,credits,rate_version,idempotency_key,source_ref,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
    newId('use'),
    tenantId,
    meterName,
    qty,
    qty * creditRates[meterName],
    creditRates.version,
    [tenantId, meterName, sourceRef].join('|'),
    sourceRef,
    nowIso(),
  );
}
export function usageState(tier: Tier, used: number) {
  const allowance = tierPolicy[tier].allowance;
  return {
    used,
    allowance,
    ratio: used / allowance,
    alert: used >= allowance ? 'ceiling' : used >= allowance * 0.8 ? 'near_limit' : null,
    optionalJobsPaused: used >= allowance,
    overageCredits: Math.ceil(Math.max(0, used - allowance) * 1.5),
  };
}
