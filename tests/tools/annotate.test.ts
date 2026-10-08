import { it, expect } from 'vitest';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool } from '../../packages/tools/src/index';
it('results carry evidence tags, metric versions and quality statuses', async () => {
  const f = await toolFixture();
  try {
    const result = await invokeTool(f.ctx, 'getMoneyNumber', {});
    expect(result).toMatchObject({
      ok: true,
      data: { metric: { value: 123400, status: 'OK' } },
      annotations: {
        evidence: ['OBSERVED'],
        metric_versions: ['revenue_collected@1'],
        quality_status: ['OK'],
        source_ids: ['con_tool_a'],
      },
    });
  } finally {
    f.close();
  }
});
it('stored history is returned with pinned versions and bounded rows', async () => {
  const f = await toolFixture();
  try {
    const result = await invokeTool(f.ctx, 'getMetricSeries', {
      metric_id: 'revenue_collected',
      from: '2026-01-01T00:00:00.000Z',
      to: '2027-01-01T00:00:00.000Z',
      limit: 1,
    });
    expect(result).toMatchObject({
      ok: true,
      data: { values: [{ id: 'mval_tool_a', metric: { version: 1, value: 123400 } }] },
    });
  } finally {
    f.close();
  }
});
