import { it, expect } from 'vitest';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { contextFromSession } from '../../packages/tenant-db/src/index';
import { invokeTool } from '../../packages/tools/src/index';
it('every invocation records its channel', async () => {
  const f = await toolFixture();
  try {
    const staff = await contextFromSession(f.env, {
      ...f.session,
      kind: 'staff',
      roles: ['founder'],
    });
    await invokeTool(f.ctx, 'getMoneyNumber', {}, { channel: 'http' });
    await invokeTool(staff, 'getMoneyNumber', {}, { channel: 'console' });
    expect(await invokeTool(f.ctx, 'getMoneyNumber', {}, { channel: 'mcp' })).toMatchObject({
      ok: false,
      code: 'FORBIDDEN_ROLE',
    });
    expect(
      f.a
        .prepare('SELECT channel FROM tool_invocation ORDER BY id')
        .all()
        .map((r) => r.channel),
    ).toEqual(['http', 'console', 'mcp']);
  } finally {
    f.close();
  }
});
it('HTTP and console share one actor limit', async () => {
  const f = await toolFixture();
  try {
    const staff = await contextFromSession(f.env, {
      ...f.session,
      kind: 'staff',
      roles: ['founder'],
    });
    for (let n = 0; n < 60; n++)
      expect(
        (
          await invokeTool(
            staff,
            'getMetricDefinition',
            { metric_id: 'lead_count' },
            { channel: n % 2 ? 'console' : 'http' },
          )
        ).ok,
      ).toBe(true);
    expect(
      await invokeTool(
        staff,
        'getMetricDefinition',
        { metric_id: 'lead_count' },
        { channel: 'console' },
      ),
    ).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
  } finally {
    f.close();
  }
});
