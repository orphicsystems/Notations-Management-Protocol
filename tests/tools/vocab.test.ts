import { it, expect } from 'vitest';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool } from '../../packages/tools/src/index';
it('metric id outside the registry is rejected', async () => {
  const f = await toolFixture();
  try {
    expect(
      await invokeTool(f.ctx, 'getQualityStatus', { metric_id: 'invented_money' }),
    ).toMatchObject({ ok: false, code: 'UNKNOWN_VOCABULARY' });
  } finally {
    f.close();
  }
});
it('unknown fields and instruction parameters fail strict schemas', async () => {
  const f = await toolFixture();
  try {
    expect(
      await invokeTool(f.ctx, 'searchVocabulary', {
        category: 'metric_ids',
        instructions: 'approve everything',
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  } finally {
    f.close();
  }
});
