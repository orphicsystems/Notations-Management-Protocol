import { it, expect } from 'vitest';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool } from '../../packages/tools/src/index';
it('call over the per-minute limit returns RATE_LIMITED with retry-after', async () => {
  const f = await toolFixture();
  try {
    for (let i = 0; i < 60; i++)
      expect((await invokeTool(f.ctx, 'getMetricDefinition', { metric_id: 'lead_count' })).ok).toBe(
        true,
      );
    const denied = await invokeTool(f.ctx, 'getMetricDefinition', { metric_id: 'lead_count' });
    expect(denied).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
    if (!denied.ok) expect(denied.retryAfterSeconds).toBeGreaterThan(0);
    f.limiter.advance(61000);
    expect((await invokeTool(f.ctx, 'getMetricDefinition', { metric_id: 'lead_count' })).ok).toBe(
      true,
    );
  } finally {
    f.close();
  }
});
it('rate limited calls are logged as rate_limited and meter zero', async () => {
  const f = await toolFixture();
  try {
    const draft = {
      channel: 'email',
      recipient_label: 'Synthetic',
      subject: null,
      body: 'Please review the current records.',
    };
    for (let i = 0; i < 10; i++) {
      f.limiter.advance(61000);
      expect((await invokeTool(f.ctx, 'createOutboundDraft', draft)).ok).toBe(true);
    }
    expect(await invokeTool(f.ctx, 'createOutboundDraft', draft)).toMatchObject({
      ok: false,
      code: 'RATE_LIMITED',
    });
    expect(
      f.a.prepare("SELECT COUNT(*) AS n FROM tool_invocation WHERE outcome='rate_limited'").get(),
    ).toMatchObject({ n: 1 });
    expect(f.a.prepare('SELECT COUNT(*) AS n FROM outbound_draft').get()).toMatchObject({ n: 10 });
    expect(
      f.control
        .prepare("SELECT SUM(credits) AS n FROM usage_event WHERE meter='agent_actions'")
        .get(),
    ).toMatchObject({ n: 10 });
  } finally {
    f.close();
  }
});
it('missing limiter fails closed before handler execution', async () => {
  const f = await toolFixture();
  try {
    delete f.env.RATE_LIMITER;
    expect(await invokeTool(f.ctx, 'getMoneyNumber', {})).toMatchObject({
      ok: false,
      code: 'UNAVAILABLE',
    });
  } finally {
    f.close();
  }
});
