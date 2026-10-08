import { Evidence, QualityStatus } from '../../schema/src/index';
import { metricIds } from '../../schema/src/vocabulary';
import type { Annotations, CanonicalContext } from './define';
export function annotate(data: unknown, context: CanonicalContext): Annotations {
  const evidence = new Set<Annotations['evidence'][number]>(),
    quality = new Set<Annotations['quality_status'][number]>(),
    versions = new Set(context.metrics.map((m) => m.id + '@' + m.version)),
    sources = new Set<string>();
  function visit(value: unknown) {
    if (Array.isArray(value)) {
      for (const v of value) visit(v);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const v = value as Record<string, unknown>;
    const e = Evidence.safeParse(v.evidence);
    if (e.success) evidence.add(e.data);
    const q = QualityStatus.safeParse(v.status ?? v.quality_status);
    if (q.success) quality.add(q.data);
    const version = v.version ?? v.metric_version;
    if (
      typeof v.metric_id === 'string' &&
      metricIds.includes(v.metric_id) &&
      Number.isInteger(version)
    )
      versions.add(v.metric_id + '@' + String(version));
    if (Array.isArray(v.source_ids))
      for (const id of v.source_ids) if (typeof id === 'string') sources.add(id);
    for (const child of Object.values(v)) if (child && typeof child === 'object') visit(child);
  }
  visit(data);
  return {
    evidence: [...evidence].sort(),
    metric_versions: [...versions].sort(),
    quality_status: [...quality].sort(),
    source_ids: [...sources].sort(),
  };
}
