import { it, expect } from 'vitest';
import { canonical, sha256 } from '../../packages/core/src/index';
import { toolFixture, INJECTION } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool } from '../../packages/tools/src/index';
it('every invocation is logged with input hash and outcome', async () => {
  const f = await toolFixture();
  try {
    await invokeTool(f.ctx, 'getMoneyNumber', {});
    const input = { decision_id: 'invented' };
    await invokeTool(f.ctx, 'explainDecision', input);
    await invokeTool(f.ctx, 'unknown_secret_' + INJECTION, { secret: INJECTION });
    const rows = f.a
      .prepare('SELECT tool_name,input_sha256,outcome,channel FROM tool_invocation ORDER BY id')
      .all();
    expect(rows).toEqual([
      {
        tool_name: 'getMoneyNumber',
        input_sha256: await sha256(canonical({})),
        outcome: 'ok',
        channel: 'http',
      },
      {
        tool_name: 'explainDecision',
        input_sha256: await sha256(canonical(input)),
        outcome: 'rejected',
        channel: 'http',
      },
      {
        tool_name: 'unknown',
        input_sha256: await sha256(canonical({ secret: INJECTION })),
        outcome: 'rejected',
        channel: 'http',
      },
    ]);
    expect(JSON.stringify(rows)).not.toContain(INJECTION);
    expect(JSON.stringify(f.audit.prepare('SELECT * FROM audit_event').all())).not.toContain(
      INJECTION,
    );
  } finally {
    f.close();
  }
});
it('only successful draft tools consume credits and no bodies reach logs', async () => {
  const f = await toolFixture();
  try {
    await invokeTool(f.ctx, 'getMoneyNumber', {});
    await invokeTool(f.ctx, 'createOutboundDraft', {
      channel: 'email',
      recipient_label: 'Synthetic',
      subject: null,
      body: INJECTION,
    });
    expect(
      f.control
        .prepare(
          "SELECT COUNT(*) AS n,SUM(credits) AS credits FROM usage_event WHERE meter='agent_actions'",
        )
        .get(),
    ).toMatchObject({ n: 1, credits: 1 });
    expect(JSON.stringify(f.a.prepare('SELECT * FROM tool_invocation').all())).not.toContain(
      INJECTION,
    );
    expect(() => f.a.exec("UPDATE tool_invocation SET outcome='ok'")).toThrow('append-only');
  } finally {
    f.close();
  }
});
