import { it, expect } from 'vitest';
import { z } from 'zod';
import { registry } from '../../packages/tools/src/index';
import { metricIds } from '../../packages/schema/src/vocabulary';
it('no tool declares a send, delete, export or fetch side effect', () => {
  expect(registry).toHaveLength(10);
  expect(
    registry.filter((t) => t.sideEffect !== 'none').map((t) => [t.name, t.sideEffect]),
  ).toEqual([['createOutboundDraft', 'draft']]);
  for (const name of ['send', 'approve', 'release', 'delete', 'export', 'fetch', 'query', 'sql'])
    expect(registry.some((t) => t.name === name)).toBe(false);
});
it('every tool input is a Zod schema with vocabulary-backed enums', () => {
  for (const tool of registry) {
    expect(tool.input).toBeInstanceOf(z.ZodType);
    const schema = z.toJSONSchema(tool.input) as { additionalProperties?: boolean };
    expect(schema.additionalProperties).toBe(false);
  }
  const tool = registry.find((t) => t.name === 'getMetricDefinition')!;
  for (const id of metricIds) expect(tool.input.safeParse({ metric_id: id }).success).toBe(true);
  expect(tool.input.safeParse({ metric_id: 'invented' }).success).toBe(false);
});
