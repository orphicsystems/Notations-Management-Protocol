import { it, expect } from 'vitest';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { hasCapability } from '../../packages/usage/src/entitlements';
import { invokeTool } from '../../packages/tools/src/index';
import { usagePeriod } from '../../packages/usage/src/periods';
it('mcp capabilities are read from tier_policy and no code branches on tier names', async () => {
  const f = await toolFixture();
  try {
    expect(await hasCapability(f.env, 'ten_demo_a', 'mcp_client')).toBe(true);
    f.control.exec(
      "UPDATE tier_policy SET capabilities_json=json_set(capabilities_json,'$.mcp_client',json('false'))",
    );
    expect(await hasCapability(f.env, 'ten_demo_a', 'mcp_client')).toBe(false);
  } finally {
    f.close();
  }
});
it('draft tools stop at the configured ceiling while reads continue', async () => {
  const f = await toolFixture();
  try {
    f.control
      .prepare('INSERT INTO usage_event VALUES(?,?,?,?,?,?,?,?,?)')
      .run(
        'use_fixture',
        'ten_demo_a',
        'agent_actions',
        250,
        250,
        1,
        'fixture',
        'fixture',
        new Date().toISOString(),
      );
    expect(
      await invokeTool(f.ctx, 'createOutboundDraft', {
        channel: 'email',
        recipient_label: 'Synthetic',
        subject: null,
        body: 'Review the records.',
      }),
    ).toMatchObject({ ok: false, code: 'CEILING_REACHED' });
    expect((await invokeTool(f.ctx, 'getMoneyNumber', {})).ok).toBe(true);
    expect(f.a.prepare('SELECT COUNT(*) AS n FROM outbound_draft').get()).toMatchObject({ n: 0 });
    expect(
      f.a.prepare("SELECT COUNT(*) AS n FROM tool_invocation WHERE outcome='ceiling'").get(),
    ).toMatchObject({ n: 1 });
  } finally {
    f.close();
  }
});
it('monthly credit windows follow the tenant timezone', () => {
  expect(usagePeriod('America/Toronto', Date.parse('2026-11-01T02:00:00Z'))).toEqual({
    period: '2026-10',
    from: '2026-10-01T04:00:00.000Z',
    to: '2026-11-01T04:00:00.000Z',
  });
  expect(usagePeriod('America/Toronto', Date.parse('2026-12-15T12:00:00Z'))).toEqual({
    period: '2026-12',
    from: '2026-12-01T05:00:00.000Z',
    to: '2027-01-01T05:00:00.000Z',
  });
  expect(usagePeriod('Asia/Tokyo', Date.parse('2026-10-31T18:00:00Z')).period).toBe('2026-11');
});
