import { z } from 'zod';
import { assert, canonical, sha256 } from '../../core/src/index';
import type { SourceRecord } from '../../schema/src/index';
import { coverage, envelope } from '../../quality/src/index';
export const definitionSchema = z.object({
  id: z.string().regex(/^[a-z_]+$/),
  version: z.number().int().positive(),
  name: z.string().max(60),
  plain_definition: z.string().min(1),
  unit: z.enum(['currency', 'count']),
  owner_role: z.enum(['founder', 'operator']),
  record_type: z.string(),
  kind: z.enum(['sum', 'count']),
  effective_from: z.iso.datetime(),
  effective_to: z.iso.datetime().nullable(),
  refresh_cadence_s: z.number().positive(),
  max_age_s: z.number().positive(),
  completeness_min: z.number().min(0).max(1),
});
export type MetricDefinition = z.infer<typeof definitionSchema>;
export const definitions: MetricDefinition[] = [
  [
    'revenue_collected',
    'Revenue collected',
    'Total collected payments in the selected period.',
    'payment',
    'sum',
    'currency',
  ],
  [
    'pipeline_value_open',
    'Open pipeline',
    'Value of open deals in the selected period.',
    'deal',
    'sum',
    'currency',
  ],
  [
    'lead_count',
    'New leads',
    'Distinct lead origins in the selected period.',
    'lead',
    'count',
    'count',
  ],
  [
    'campaign_spend_total',
    'Campaign spend',
    'Recorded campaign spending in the selected period.',
    'campaign_spend',
    'sum',
    'currency',
  ],
  [
    'unpaid_invoice_count',
    'Unpaid invoices',
    'Distinct unpaid invoices in the selected period.',
    'invoice',
    'count',
    'count',
  ],
  [
    'retainer_revenue',
    'Retainer revenue',
    'Recorded retainer revenue in the selected period.',
    'client_retainer',
    'sum',
    'currency',
  ],
  [
    'brand_deal_revenue',
    'Brand deal revenue',
    'Recorded brand deal revenue in the selected period.',
    'brand_deal',
    'sum',
    'currency',
  ],
  [
    'subscription_revenue',
    'Subscription revenue',
    'Aggregate subscription revenue in the selected period.',
    'subscription_revenue_aggregate',
    'sum',
    'currency',
  ],
  [
    'promo_spend_total',
    'Promotion spending',
    'Recorded promotion spending in the selected period.',
    'promo_spend',
    'sum',
    'currency',
  ],
].map(([id, name, plain_definition, record_type, kind, unit]) =>
  definitionSchema.parse({
    id,
    name,
    plain_definition,
    record_type,
    kind,
    unit,
    version: 1,
    owner_role: 'operator',
    effective_from: '2026-10-08T00:00:00.000Z',
    effective_to: null,
    refresh_cadence_s: 3600,
    max_age_s: 7200,
    completeness_min: 0.95,
  }),
);
export function definition(id: string) {
  const d = definitions.find((d) => d.id === id);
  assert(d, 'METRIC_NOT_REGISTERED', 422);
  return d;
}
export async function computeMetric(
  id: string,
  records: SourceRecord[],
  currency: string,
  expected: { sources: number; reporting: number; records: number | null; quarantined: number },
  from: string,
  to: string,
) {
  const def = definition(id);
  const candidates = records.filter(
    (r) =>
      r.record_type === def.record_type &&
      r.occurred_at >= from &&
      r.occurred_at < to &&
      (id !== 'pipeline_value_open' || r.status === 'open') &&
      (id !== 'unpaid_invoice_count' || r.status === 'unpaid'),
  );
  const byOrigin = new Map<string, SourceRecord>();
  for (const r of [...candidates].sort((a, b) => a.retrieved_at.localeCompare(b.retrieved_at)))
    if (!byOrigin.has(r.origin_id)) byOrigin.set(r.origin_id, r);
  const unique = [...byOrigin.values()],
    included = unique.filter((r) => def.unit !== 'currency' || r.currency === currency),
    excluded = unique.length - included.length;
  const value =
    included.length === 0
      ? null
      : def.kind === 'count'
        ? included.length
        : included.reduce((sum, r) => {
            assert(r.amount_minor !== null, 'SCHEMA_FAIL', 422);
            const next = sum + r.amount_minor;
            assert(Number.isSafeInteger(next), 'MONEY_OVERFLOW', 422);
            return next;
          }, 0);
  const cov = coverage(
    expected.reporting,
    expected.sources,
    Math.max(0, records.length - excluded),
    expected.records,
  );
  const asOf =
    candidates
      .map((r) => r.retrieved_at)
      .sort()
      .at(-1) ?? null;
  return {
    envelope: envelope({
      metric_id: id,
      version: def.version,
      value,
      unit: def.unit,
      currency: def.unit === 'currency' ? currency : null,
      ...cov,
      as_of: asOf,
      definition: def.plain_definition,
      schemaFail: expected.quarantined > 0,
    }),
    inputHash: await sha256(
      canonical({
        hashes: included.map((r) => r.content_sha256).sort(),
        currency,
        expected,
        from,
        to,
        version: def.version,
      }),
    ),
  };
}
