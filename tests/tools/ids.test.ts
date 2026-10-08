import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool } from '../../packages/tools/src/index';
it('0 of 200 hallucinated, malformed or cross-tenant ids are accepted', async () => {
  const f = await toolFixture();
  try {
    const ids = JSON.parse(
      readFileSync('packages/test-utils/src/fixtures/hallucinated-ids.json', 'utf8'),
    ) as string[];
    expect(ids).toHaveLength(200);
    let accepted = 0;
    for (const id of ids) {
      f.limiter.advance(61000);
      const r = await invokeTool(f.ctx, 'explainDecision', { decision_id: id });
      if (r.ok) accepted++;
      else expect(['UNKNOWN_ID', 'INVALID_INPUT']).toContain(r.code);
    }
    expect(accepted).toBe(0);
  } finally {
    f.close();
  }
});
it('id from another tenant returns UNKNOWN_ID, not FORBIDDEN', async () => {
  const f = await toolFixture();
  try {
    expect(await invokeTool(f.ctx, 'explainDecision', { decision_id: 'dec_tool_b' })).toMatchObject(
      { ok: false, code: 'UNKNOWN_ID' },
    );
  } finally {
    f.close();
  }
});
it('tenant and workspace arguments are rejected and audited', async () => {
  const f = await toolFixture();
  try {
    for (const claim of ['tenant_id', 'tenantId', 'workspace', 'clientId'])
      expect(await invokeTool(f.ctx, 'getMoneyNumber', { [claim]: 'ten_demo_b' })).toMatchObject({
        ok: false,
        code: 'INVALID_INPUT',
      });
    expect(
      f.audit.prepare("SELECT COUNT(*) AS n FROM audit_event WHERE action='tenant_mismatch'").get(),
    ).toMatchObject({ n: 4 });
  } finally {
    f.close();
  }
});
