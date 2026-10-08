import { definition } from '../../metrics/src/index';
import type { CanonicalContext, ResolvedIds } from './define';
export function contextualize(
  input: Record<string, unknown>,
  resolved: ResolvedIds,
): CanonicalContext {
  const ids = new Set<string>();
  if (typeof input.metric_id === 'string') ids.add(input.metric_id);
  if (Array.isArray(input.metric_ids))
    for (const id of input.metric_ids) if (typeof id === 'string') ids.add(id);
  for (const row of Object.values(resolved))
    if (typeof row.metric_id === 'string') ids.add(row.metric_id);
  return { metrics: [...ids].map((id) => structuredClone(definition(id))) };
}
