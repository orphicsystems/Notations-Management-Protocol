import { z } from 'zod';
import { Evidence, QualityStatus } from '../../schema/src/index';
import { MetricId, DecisionStatus } from '../../schema/src/vocabulary';
export const metricView = z
  .object({
    metric_id: MetricId,
    version: z.number().int().positive(),
    value: z.number().finite().nullable(),
    unit: z.string().max(32),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .nullable(),
    status: QualityStatus,
    completeness: z.number().min(0).max(1),
    source_coverage: z.number().min(0).max(1),
    record_coverage: z.number().min(0).max(1),
    as_of: z.iso.datetime().nullable(),
    evidence: Evidence,
    definition: z.string().max(2000),
    reason: z.string().max(128).nullable(),
  })
  .strict();
export const periodView = z
  .object({ from: z.iso.datetime(), to: z.iso.datetime(), label: z.string().max(80) })
  .strict();
export const dashboardView = z
  .object({
    period: periodView,
    metrics: z.array(metricView).max(200),
    source_ids: z.array(z.string().max(128)).max(200),
  })
  .strict();
export const decisionView = z
  .object({
    id: z.string(),
    metric_id: MetricId,
    metric_version: z.number().int().positive(),
    grade: z.number().int().min(1).max(5),
    status: DecisionStatus,
    rule_version: z.string().max(128),
    explanation: z.string().max(8000),
    evidence: Evidence,
    created_at: z.iso.datetime(),
  })
  .strict();
export const qualityView = metricView.pick({
  metric_id: true,
  version: true,
  status: true,
  completeness: true,
  source_coverage: true,
  record_coverage: true,
  as_of: true,
  evidence: true,
  reason: true,
});
