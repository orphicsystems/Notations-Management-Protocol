import { nowIso } from '../../core/src/index';
import { recordAudit } from '../../audit/src/index';
import {
  tenantStore,
  environmentFromContext,
  tsql,
  type TenantContext,
} from '../../tenant-db/src/index';
import type { ToolOutcome } from '../../schema/src/enums';
import type { InvokeOptions } from './invoke-options';
export async function logInvocation(
  ctx: TenantContext,
  id: string,
  name: string,
  version: number,
  inputHash: string,
  outcome: ToolOutcome,
  options: InvokeOptions,
  errorCode: string | null,
) {
  await tenantStore(ctx).run(
    tsql`INSERT INTO tool_invocation(id,tenant_id,tool_name,tool_version,actor_id,input_sha256,outcome,created_at,channel,actor_type,error_code,grant_id,request_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    ctx.tenantId,
    name,
    String(version),
    ctx.actor.user_id,
    inputHash,
    outcome,
    nowIso(),
    options.channel,
    ctx.actor.kind,
    errorCode,
    options.grantId ?? null,
    ctx.requestId,
  );
  await recordAudit(
    environmentFromContext(ctx),
    ctx,
    outcome === 'ok' ? 'tool.completed' : 'tool.denied',
    id,
    { content_hash: inputHash, status: outcome, ...(errorCode ? { reason_code: errorCode } : {}) },
    outcome === 'ok' ? 'allowed' : 'refused',
  );
}
