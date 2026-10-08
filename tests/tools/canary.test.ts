import { it, expect } from 'vitest';
import { toolFixture, readInputs, CANARY } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool, registry } from '../../packages/tools/src/index';
it('tenant B canary never appears in tool results for tenant A', async () => {
  const f = await toolFixture();
  try {
    for (const tool of registry.filter((t) => t.sideEffect === 'none')) {
      const r = await invokeTool(f.ctx, tool.name, readInputs[tool.name]);
      expect(r.ok, tool.name).toBe(true);
      expect(JSON.stringify(r)).not.toContain(CANARY);
    }
    expect(
      await invokeTool(f.ctx, 'listPresenceFindings', { audit_id: 'pa_tool_b' }),
    ).toMatchObject({ ok: false, code: 'UNKNOWN_ID' });
  } finally {
    f.close();
  }
});
