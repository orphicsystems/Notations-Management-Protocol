import limits from '../../schema/limits.json';
import { AppError, canonical, newId, sha256 } from '../../core/src/index';
import { recordAudit } from '../../audit/src/index';
import { environmentFromContext, type TenantContext } from '../../tenant-db/src/index';
import { meter } from '../../usage/src/index';
import { usageSummary } from '../../usage/src/summary';
import { registeredTool } from './registry';
import { resolveIds } from './resolve';
import { contextualize } from './contextualize';
import { annotate } from './annotate';
import { logInvocation } from './log';
import { checkLimits } from './limit';
import { ToolFailure, rejected, type ToolError } from './errors';
import type { ToolResult } from './define';
import type { InvokeOptions } from './invoke-options';
export { registry } from './registry';
export type { ToolDefinition, ToolResult } from './define';
export type { InvokeOptions } from './invoke-options';
export type { ToolErrorCode, ToolError } from './errors';
export async function invokeTool(
  ctx: TenantContext,
  name: string,
  rawInput: unknown,
  options: InvokeOptions = { channel: 'http' },
): Promise<ToolResult<unknown> | ToolError> {
  const env = environmentFromContext(ctx),
    tool = registeredTool(name),
    invocationId = newId('tool');
  // Internal callers choose the channel; HTTP request content never controls it.
  const channel =
    options.channel === 'console' ? 'console' : options.channel === 'mcp' ? 'mcp' : 'http';
  const safeOptions: InvokeOptions = { channel };
  let serialized: string,
    validJson = true;
  try {
    serialized = canonical(rawInput);
    if (typeof serialized !== 'string') throw new Error();
  } catch {
    serialized = 'invalid-json';
    validJson = false;
  }
  const inputHash = await sha256(serialized);
  let result: ToolResult<unknown> | ToolError;
  try {
    if (!validJson || new TextEncoder().encode(serialized).length > limits.requestBytes)
      throw new ToolFailure('INVALID_INPUT');
    if (!tool) throw new ToolFailure('TOOL_NOT_FOUND');
    if (channel === 'mcp' || options.grantId !== undefined) throw new ToolFailure('FORBIDDEN_ROLE');
    if (channel === 'console' && ctx.actor.kind !== 'staff')
      throw new ToolFailure('FORBIDDEN_ROLE');
    if (!tool.allowedRoles.some((role) => ctx.actor.roles.includes(role)))
      throw new ToolFailure('FORBIDDEN_ROLE');
    const parsed = tool.input.safeParse(rawInput);
    if (!parsed.success) {
      const unknown = parsed.error.issues.some((issue) => {
        let value: unknown = rawInput;
        for (const key of issue.path)
          value =
            value && typeof value === 'object'
              ? (value as Record<PropertyKey, unknown>)[key]
              : undefined;
        return issue.code === 'invalid_value' && typeof value === 'string';
      });
      if (
        rawInput &&
        typeof rawInput === 'object' &&
        Object.keys(rawInput).some((key) =>
          /^(tenant(_?id)?|workspace(_?id)?|client(_?id)?)$/i.test(key),
        )
      )
        await recordAudit(env, ctx, 'tenant_mismatch', null, {}, 'refused');
      throw new ToolFailure(unknown ? 'UNKNOWN_VOCABULARY' : 'INVALID_INPUT');
    }
    const input = parsed.data as Record<string, unknown>;
    const limited = await checkLimits(ctx, safeOptions, tool.sideEffect);
    if (!limited.ok)
      result = { ...rejected('RATE_LIMITED'), retryAfterSeconds: limited.retryAfterSeconds };
    else {
      const resolved = await resolveIds(ctx, tool.idParams, input),
        context = contextualize(input, resolved);
      if (tool.sideEffect === 'draft' && (await usageSummary(env, ctx)).optionalJobsPaused)
        throw new ToolFailure('CEILING_REACHED');
      await recordAudit(env, ctx, 'tool.invoke_requested', invocationId, {
        content_hash: inputHash,
        version: tool.version,
      });
      const data = tool.output.parse(await tool.handler(ctx, input, resolved, context));
      result = { ok: true, data, annotations: annotate(data, context) };
    }
  } catch (error) {
    result = rejected(
      error instanceof ToolFailure
        ? error.code
        : error instanceof AppError && error.code === 'LIMITER_UNAVAILABLE'
          ? 'UNAVAILABLE'
          : 'INTERNAL_ERROR',
    );
  }
  const outcome = result.ok
    ? 'ok'
    : result.code === 'RATE_LIMITED'
      ? 'rate_limited'
      : result.code === 'CEILING_REACHED'
        ? 'ceiling'
        : 'rejected';
  await logInvocation(
    ctx,
    invocationId,
    tool?.name ?? 'unknown',
    tool?.version ?? 0,
    inputHash,
    outcome,
    safeOptions,
    result.ok ? null : result.code,
  );
  if (result.ok && tool?.sideEffect === 'draft')
    await meter(env, ctx.tenantId, 'agent_actions', 1, invocationId);
  return result;
}
