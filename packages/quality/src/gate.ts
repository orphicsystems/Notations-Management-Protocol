import {
  policy,
  type QualityStatus,
  type MetricEnvelope,
  type Evidence,
} from '../../schema/src/index';
export function coverage(
  reporting: number,
  sources: number,
  received: number,
  expected: number | null,
) {
  const source = sources > 0 ? Math.min(1, reporting / sources) : 0;
  const record = expected !== null && expected > 0 ? Math.min(1, received / expected) : 0;
  return {
    source_coverage: source,
    record_coverage: record,
    completeness: Math.min(source, record),
  };
}
export interface GateInput {
  schemaFail: boolean;
  value: number | null;
  completeness: number;
  sourceConflict: boolean;
  asOf: string | null;
  maxAgeS?: number;
  minCompleteness?: number;
  now?: number;
}
export function qualityGate(i: GateInput): QualityStatus {
  if (i.schemaFail) return 'SCHEMA_FAIL';
  if (i.value === null) return 'NO_DATA';
  if (i.completeness < (i.minCompleteness ?? policy.completenessMin)) return 'INCOMPLETE';
  if (i.sourceConflict) return 'SOURCE_CONFLICT';
  if (!i.asOf || (i.now ?? Date.now()) - Date.parse(i.asOf) > (i.maxAgeS ?? policy.maxAgeS) * 1000)
    return 'STALE';
  return 'OK';
}
export function envelope(
  i: Omit<MetricEnvelope, 'status' | 'reason' | 'evidence'> & {
    schemaFail?: boolean;
    sourceConflict?: boolean;
    evidence?: Evidence;
    now?: number;
  },
): MetricEnvelope {
  const status = qualityGate({
    schemaFail: i.schemaFail ?? false,
    sourceConflict: i.sourceConflict ?? false,
    value: i.value,
    completeness: i.completeness,
    asOf: i.as_of,
    ...(i.now === undefined ? {} : { now: i.now }),
  });
  return {
    metric_id: i.metric_id,
    version: i.version,
    value: ['OK', 'STALE'].includes(status) ? i.value : null,
    unit: i.unit,
    currency: i.currency,
    status,
    completeness: i.completeness,
    source_coverage: i.source_coverage,
    record_coverage: i.record_coverage,
    as_of: i.as_of,
    evidence: i.evidence ?? 'OBSERVED',
    definition: i.definition,
    reason: status === 'OK' ? null : status,
  };
}
