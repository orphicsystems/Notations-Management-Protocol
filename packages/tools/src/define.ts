import type { z } from 'zod';
import type { Role, Evidence, QualityStatus } from '../../schema/src/index';
import type { TenantContext } from '../../tenant-db/src/index';
import type { MetricDefinition } from '../../metrics/src/index';
export type EntityKind =
  'metric' | 'metric_value' | 'decision' | 'connector' | 'presence_audit' | 'draft';
export interface ResolvedIds {
  [parameter: string]: Record<string, unknown>;
}
export interface CanonicalContext {
  metrics: MetricDefinition[];
}
export interface Annotations {
  evidence: Evidence[];
  metric_versions: string[];
  quality_status: QualityStatus[];
  source_ids: string[];
}
export interface ToolResult<O> {
  ok: true;
  data: O;
  annotations: Annotations;
}
export interface ToolDefinition<I extends z.ZodType = z.ZodType, O = unknown> {
  name: string;
  version: number;
  description: string;
  input: I;
  output: z.ZodType<O>;
  idParams: Readonly<Record<string, EntityKind>>;
  sideEffect: 'none' | 'draft';
  allowedRoles: readonly Role[];
  handler(
    ctx: TenantContext,
    input: z.output<I>,
    resolved: ResolvedIds,
    canonical: CanonicalContext,
  ): Promise<O>;
}
export function defineTool<I extends z.ZodType, O>(
  definition: ToolDefinition<I, O>,
): ToolDefinition<I, O> {
  return Object.freeze({
    ...definition,
    idParams: Object.freeze({ ...definition.idParams }),
    allowedRoles: Object.freeze([...definition.allowedRoles]),
  });
}
