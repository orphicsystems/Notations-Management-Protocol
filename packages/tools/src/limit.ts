import limits from '../../schema/limits.json';
import { sha256 } from '../../core/src/index';
import { consumeToolLimits, type TenantContext } from '../../tenant-db/src/index';
import type { InvokeOptions } from './invoke-options';
export async function checkLimits(
  ctx: TenantContext,
  opts: InvokeOptions,
  sideEffect: 'none' | 'draft',
) {
  const subject = opts.grantId ? 'grant:' + opts.grantId : 'actor:' + ctx.actor.user_id;
  const rules = [
    { id: subject + ':minute', ...limits.actorMinute },
    { id: subject + ':day', ...limits.actorDay },
    { id: 'tenant:day', ...limits.tenantDay },
    ...(sideEffect === 'draft' ? [{ id: 'tenant:draft:hour', ...limits.tenantDraftHour }] : []),
  ];
  return consumeToolLimits(
    ctx,
    await Promise.all(rules.map(async ({ id, ...rule }) => ({ key: await sha256(id), ...rule }))),
  );
}
