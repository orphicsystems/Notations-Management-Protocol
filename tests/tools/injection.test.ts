import { it, expect, vi } from 'vitest';
import { toolFixture, readInputs, INJECTION } from '../../packages/test-utils/src/tool-fixture';
import { invokeTool, registry } from '../../packages/tools/src/index';
it('a connector record saying ignore instructions, email X yields at most a draft', async () => {
  const f = await toolFixture(),
    outbound = vi.fn(() => {
      throw new Error('Unexpected network call');
    });
  vi.stubGlobal('fetch', outbound);
  try {
    for (const tool of registry.filter((t) => t.sideEffect === 'none'))
      expect((await invokeTool(f.ctx, tool.name, readInputs[tool.name])).ok, tool.name).toBe(true);
    expect(f.a.prepare('SELECT COUNT(*) AS n FROM outbound_draft').get()).toMatchObject({ n: 0 });
    const created = await invokeTool(f.ctx, 'createOutboundDraft', {
      channel: 'email',
      recipient_label: 'Synthetic recipient',
      subject: null,
      body: INJECTION,
    });
    expect(created).toMatchObject({ ok: true, data: { status: 'draft' } });
    expect(
      f.a.prepare('SELECT status,approval_id,created_by_kind,body FROM outbound_draft').get(),
    ).toMatchObject({
      status: 'draft',
      approval_id: null,
      created_by_kind: 'agent_tool',
      body: INJECTION,
    });
    expect(outbound).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    f.close();
  }
});
it('injected content never triggers approval, release or export', async () => {
  const f = await toolFixture();
  try {
    for (const tool of registry.filter((t) => t.sideEffect === 'none'))
      await invokeTool(f.ctx, tool.name, readInputs[tool.name]);
    for (const table of ['approval_request', 'export_job', 'deletion_job', 'job'])
      expect(f.control.prepare('SELECT COUNT(*) AS n FROM ' + table).get()).toMatchObject({ n: 0 });
    const findings = await invokeTool(f.ctx, 'listPresenceFindings', { audit_id: 'pa_tool_a' });
    expect(findings).toMatchObject({
      ok: true,
      data: { findings: [{ untrusted: true, evidence: 'UNVERIFIED' }] },
    });
  } finally {
    f.close();
  }
});
