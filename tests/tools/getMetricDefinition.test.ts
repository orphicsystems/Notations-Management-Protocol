import { it, expect } from 'vitest';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool } from '../../packages/tools/src/index';
it('unknown metric id returns UNKNOWN_VOCABULARY', async () => {
  const f = await toolFixture();
  try {
    expect(await invokeTool(f.ctx, 'getMetricDefinition', { metric_id: 'made_up' })).toMatchObject({
      ok: false,
      code: 'UNKNOWN_VOCABULARY',
    });
  } finally {
    f.close();
  }
});
it('definition is returned with id at version and effective dates', async () => {
  const f = await toolFixture();
  try {
    expect(
      await invokeTool(f.ctx, 'getMetricDefinition', { metric_id: 'lead_count', version: 1 }),
    ).toMatchObject({
      ok: true,
      data: {
        id: 'lead_count',
        version: 1,
        effective_from: '2026-10-08T00:00:00.000Z',
        effective_to: null,
      },
    });
    expect(
      await invokeTool(f.ctx, 'getMetricDefinition', { metric_id: 'lead_count', version: 99 }),
    ).toMatchObject({ ok: false, code: 'UNKNOWN_ID' });
  } finally {
    f.close();
  }
});
