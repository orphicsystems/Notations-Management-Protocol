import { controlStore, type Env, type TenantContext } from '../../tenant-db/src/index';
import { activeTierPolicy } from './entitlements';
import { usagePeriod } from './periods';
export async function usageSummary(env: Env, ctx: TenantContext) {
  const period = usagePeriod(ctx.tenant.timezone);
  const policy = await activeTierPolicy(env, ctx.tenantId);
  const sum = await controlStore(env).first<{ used: number }>(
    'SELECT COALESCE(SUM(credits),0) AS used FROM usage_event WHERE tenant_id=? AND created_at>=? AND created_at<?',
    ctx.tenantId,
    period.from,
    period.to,
  );
  const used = sum?.used ?? 0,
    allowance = policy.allowance_credits;
  return {
    ...period,
    used,
    allowance,
    ratio: used / allowance,
    alert: used >= allowance ? 'ceiling' : used >= allowance * 0.8 ? 'near_limit' : null,
    optionalJobsPaused: used >= allowance,
    overageCredits: Math.ceil(Math.max(0, used - allowance) * policy.overage_multiplier),
  };
}
