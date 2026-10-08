import { z } from 'zod';
import { definition, definitionSchema } from '../../metrics/src/index';
import { readDashboard } from '../../metrics/src/dashboard';
import { draftInput, type Role } from '../../schema/src/index';
import {
  MetricId,
  DecisionStatus,
  VocabularyCategory,
  vocabularies,
} from '../../schema/src/vocabulary';
import {
  tenantStore,
  environmentFromContext,
  tsql,
  type TenantContext,
} from '../../tenant-db/src/index';
import { createDraft } from '../../approvals/src/index';
import { defineTool, type ToolDefinition } from './define';
import { ToolFailure } from './errors';
import { metricView, dashboardView, decisionView, qualityView, periodView } from './views';
const readers: readonly Role[] = ['client_viewer', 'client_owner', 'operator', 'founder', 'admin'];
const writers: readonly Role[] = ['client_owner', 'operator', 'founder'];
const empty = z.object({}).strict(),
  entityId = z.string().min(1).max(128),
  limit = z.number().int().min(1).max(200).default(100);
const grades = z.array(z.number().int().min(1).max(5)).min(1).max(5);
async function decisions(
  ctx: TenantContext,
  input: { id?: string; grades?: number[]; status?: string; limit: number },
) {
  const rows = await tenantStore(ctx).sql<{
    tenant_id: string;
    id: string;
    metric_id: string;
    grade: number;
    rule_version: string;
    explanation: string;
    evidence: string;
    created_at: string;
    inputs_json: string;
    status: string;
  }>(
    tsql`SELECT * FROM (SELECT d.tenant_id,d.id,d.metric_id,d.grade,d.rule_version,d.explanation,d.evidence,d.created_at,d.inputs_json,COALESCE((SELECT a.action FROM decision_action a WHERE a.tenant_id=? AND a.decision_id=d.id AND a.action IN ('acted','dismissed') ORDER BY a.created_at DESC,a.id DESC LIMIT 1),'open') AS status FROM decision_item d WHERE tenant_id=? AND (? IS NULL OR d.id=?)) WHERE (? IS NULL OR status=?) AND (? IS NULL OR grade IN (SELECT value FROM json_each(?))) ORDER BY grade DESC,created_at DESC,id LIMIT ?`,
    ctx.tenantId,
    ctx.tenantId,
    input.id ?? null,
    input.id ?? null,
    input.status ?? null,
    input.status ?? null,
    input.grades ? JSON.stringify(input.grades) : null,
    input.grades ? JSON.stringify(input.grades) : null,
    input.limit,
  );
  return rows.map(({ tenant_id: _tenant, inputs_json, ...row }) => {
    const snapshot = z
      .object({ metricId: MetricId, metricVersion: z.number().int().positive() })
      .safeParse(JSON.parse(inputs_json));
    if (
      !snapshot.success ||
      snapshot.data.metricId !== row.metric_id ||
      snapshot.data.metricVersion !== definition(row.metric_id).version
    )
      throw new ToolFailure('UNAVAILABLE');
    return { ...row, metric_version: snapshot.data.metricVersion };
  });
}
const entries: ToolDefinition[] = [
  defineTool({
    name: 'getMoneyNumber',
    version: 1,
    description: 'Read the configured money metric with its definition, evidence and quality.',
    input: empty,
    output: z
      .object({ metric: metricView, period: periodView, source_ids: z.array(z.string()).max(200) })
      .strict(),
    idParams: {},
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx) {
      const dashboard = await readDashboard(ctx);
      const metric = dashboard.metrics[0];
      if (!metric) throw new ToolFailure('UNAVAILABLE');
      return { metric, period: dashboard.period, source_ids: dashboard.source_ids };
    },
  }),
  defineTool({
    name: 'listMetrics',
    version: 1,
    description: 'Read registered workspace metrics with their freshness and completeness.',
    input: z.object({ metric_ids: z.array(MetricId).min(1).max(200).optional() }).strict(),
    output: dashboardView,
    idParams: {},
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx, input) {
      const dashboard = await readDashboard(ctx);
      return {
        ...dashboard,
        metrics: input.metric_ids
          ? dashboard.metrics.filter((m) => input.metric_ids!.includes(m.metric_id))
          : dashboard.metrics,
      };
    },
  }),
  defineTool({
    name: 'getMetricSeries',
    version: 1,
    description: 'Read stored metric values for a bounded period; missing history stays empty.',
    input: z
      .object({ metric_id: MetricId, from: z.iso.datetime(), to: z.iso.datetime(), limit })
      .strict()
      .refine(
        (i) =>
          Date.parse(i.to) > Date.parse(i.from) &&
          Date.parse(i.to) - Date.parse(i.from) <= 366 * 86400000,
        'Invalid period',
      ),
    output: z
      .object({
        metric_id: MetricId,
        values: z
          .array(
            z
              .object({
                id: z.string(),
                valid_from: z.iso.datetime(),
                valid_to: z.iso.datetime(),
                recorded_at: z.iso.datetime(),
                metric: metricView,
              })
              .strict(),
          )
          .max(200),
      })
      .strict(),
    idParams: { metric_id: 'metric' },
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx, input) {
      const rows = await tenantStore(ctx).sql<{
        tenant_id: string;
        id: string;
        metric_id: string;
        metric_version: number;
        valid_from: string;
        valid_to: string;
        recorded_at: string;
        envelope_json: string;
      }>(
        tsql`SELECT tenant_id,id,metric_id,metric_version,valid_from,valid_to,recorded_at,envelope_json FROM metric_value WHERE tenant_id=? AND metric_id=? AND valid_from>=? AND valid_to<=? ORDER BY valid_from,recorded_at,id LIMIT ?`,
        ctx.tenantId,
        input.metric_id,
        input.from,
        input.to,
        input.limit,
      );
      return {
        metric_id: input.metric_id,
        values: rows.map((row) => {
          const metric = metricView.parse(JSON.parse(row.envelope_json));
          if (metric.metric_id !== row.metric_id || metric.version !== row.metric_version)
            throw new ToolFailure('INTERNAL_ERROR');
          return {
            id: row.id,
            valid_from: row.valid_from,
            valid_to: row.valid_to,
            recorded_at: row.recorded_at,
            metric,
          };
        }),
      };
    },
  }),
  defineTool({
    name: 'listDecisionItems',
    version: 1,
    description: 'Read workspace decision items and their recorded action state.',
    input: z
      .object({ grades: grades.optional(), status: DecisionStatus.optional(), limit })
      .strict(),
    output: z.object({ items: z.array(decisionView).max(200) }).strict(),
    idParams: {},
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx, input) {
      return {
        items: await decisions(ctx, {
          limit: input.limit,
          ...(input.grades ? { grades: input.grades } : {}),
          ...(input.status ? { status: input.status } : {}),
        }),
      };
    },
  }),
  defineTool({
    name: 'explainDecision',
    version: 1,
    description: 'Read a decision explanation and the canonical metric definition.',
    input: z.object({ decision_id: entityId }).strict(),
    output: z.object({ item: decisionView, metric_definition: definitionSchema.strict() }).strict(),
    idParams: { decision_id: 'decision' },
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx, input, _resolved, canonical) {
      const item = (await decisions(ctx, { id: input.decision_id, limit: 1 }))[0];
      const metric = canonical.metrics[0];
      if (!item || !metric) throw new ToolFailure('UNKNOWN_ID');
      return { item, metric_definition: metric };
    },
  }),
  defineTool({
    name: 'createOutboundDraft',
    version: 1,
    description: 'Create a draft for human review. This tool cannot approve, release or send it.',
    input: draftInput,
    output: z.object({ id: z.string(), status: z.literal('draft') }).strict(),
    idParams: {},
    sideEffect: 'draft',
    allowedRoles: writers,
    async handler(ctx, input) {
      const result = await createDraft(environmentFromContext(ctx), ctx, input, 'agent_tool');
      return { ...result, status: 'draft' as const };
    },
  }),
  defineTool({
    name: 'getQualityStatus',
    version: 1,
    description: 'Read the quality and completeness of registered workspace metrics.',
    input: z.object({ metric_id: MetricId.optional() }).strict(),
    output: z.object({ metrics: z.array(qualityView).max(200) }).strict(),
    idParams: { metric_id: 'metric' },
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx, input) {
      const data = await readDashboard(ctx);
      return {
        metrics: data.metrics
          .filter((m) => !input.metric_id || m.metric_id === input.metric_id)
          .map((m) => qualityView.strip().parse(m)),
      };
    },
  }),
  defineTool({
    name: 'listPresenceFindings',
    version: 1,
    description: 'Read recorded site findings as untrusted text without visiting a site.',
    input: z.object({ audit_id: entityId, limit }).strict(),
    output: z
      .object({
        findings: z
          .array(
            z
              .object({
                id: z.string(),
                check_key: z.string().max(128),
                severity: z.string().max(32),
                observed_text: z.string().max(8000),
                recommendation_key: z.string().max(128),
                evidence: z.literal('UNVERIFIED'),
                untrusted: z.literal(true),
              })
              .strict(),
          )
          .max(200),
      })
      .strict(),
    idParams: { audit_id: 'presence_audit' },
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(ctx, input) {
      const rows = await tenantStore(ctx).sql<{
        tenant_id: string;
        id: string;
        check_key: string;
        severity: string;
        observed_json: string;
        recommendation_key: string;
      }>(
        tsql`SELECT tenant_id,id,check_key,severity,observed_json,recommendation_key FROM presence_finding WHERE tenant_id=? AND audit_id=? ORDER BY id LIMIT ?`,
        ctx.tenantId,
        input.audit_id,
        input.limit,
      );
      return {
        findings: rows.map(({ tenant_id: _tenant, observed_json, ...row }) => ({
          ...row,
          observed_text: observed_json.slice(0, 8000),
          evidence: 'UNVERIFIED' as const,
          untrusted: true as const,
        })),
      };
    },
  }),
  defineTool({
    name: 'searchVocabulary',
    version: 1,
    description: 'Search fixed vocabulary terms; this does not search tenant records or the web.',
    input: z
      .object({ category: VocabularyCategory, query: z.string().max(80).default('') })
      .strict(),
    output: z
      .object({ category: VocabularyCategory, terms: z.array(z.string()).max(200) })
      .strict(),
    idParams: {},
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(_ctx, input) {
      return {
        category: input.category,
        terms: vocabularies[input.category].filter((term) =>
          term.toLowerCase().includes(input.query.toLowerCase()),
        ),
      };
    },
  }),
  defineTool({
    name: 'getMetricDefinition',
    version: 1,
    description: 'Read an immutable registered metric definition and its effective dates.',
    input: z
      .object({ metric_id: MetricId, version: z.number().int().positive().optional() })
      .strict(),
    output: definitionSchema.strict(),
    idParams: { metric_id: 'metric' },
    sideEffect: 'none',
    allowedRoles: readers,
    async handler(_ctx, input, _resolved, canonical) {
      const metric = canonical.metrics[0];
      if (!metric || (input.version !== undefined && input.version !== metric.version))
        throw new ToolFailure('UNKNOWN_ID');
      return structuredClone(metric);
    },
  }),
];
const byName = new Map(entries.map((tool) => [tool.name, tool]));
export const registry = Object.freeze([...entries]);
export function registeredTool(name: string) {
  return byName.get(name);
}
