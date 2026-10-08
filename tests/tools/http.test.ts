import { it, expect } from 'vitest';
import app from '../../workers/api/src/index';
import { toolFixture } from '../../packages/test-utils/src/tool-fixture';
import { createSession } from '../../packages/auth/src/index';
it('authenticated HTTP calls use server context and cannot override the channel', async () => {
  const f = await toolFixture();
  try {
    const session = await createSession(f.env, 'usr_demo', 'client', 'ten_demo_a');
    const headers = {
      'content-type': 'application/json',
      origin: 'https://app.example.test',
      cookie: '__Host-hl_session=' + session.token + '; __Host-hl_csrf=' + session.csrf,
      'x-csrf-token': session.csrf,
    };
    const ok = await app.request(
      '/api/tools/getMoneyNumber',
      { method: 'POST', headers, body: '{}' },
      f.env,
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, data: { metric: { value: 123400 } } });
    const forged = await app.request(
      '/api/tools/getMoneyNumber',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ tenant_id: 'ten_demo_b', channel: 'mcp' }),
      },
      f.env,
    );
    expect(forged.status).toBe(422);
    expect(await forged.json()).toMatchObject({ code: 'INVALID_INPUT' });
    expect(f.a.prepare('SELECT DISTINCT channel FROM tool_invocation').all()).toEqual([
      { channel: 'http' },
    ]);
  } finally {
    f.close();
  }
});
it('tool routes enforce session, CSRF and draft roles', async () => {
  const f = await toolFixture();
  try {
    expect(
      (await app.request('/api/tools/getMoneyNumber', { method: 'POST', body: '{}' }, f.env))
        .status,
    ).toBe(401);
    const session = await createSession(f.env, 'usr_demo', 'client', 'ten_demo_a');
    const cookie = '__Host-hl_session=' + session.token + '; __Host-hl_csrf=' + session.csrf;
    expect(
      (
        await app.request(
          '/api/tools/getMoneyNumber',
          { method: 'POST', headers: { cookie, origin: 'https://app.example.test' }, body: '{}' },
          f.env,
        )
      ).status,
    ).toBe(403);
    f.control.exec("UPDATE membership SET role='client_viewer'");
    const response = await app.request(
      '/api/tools/createOutboundDraft',
      {
        method: 'POST',
        headers: {
          cookie,
          origin: 'https://app.example.test',
          'x-csrf-token': session.csrf,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          channel: 'email',
          recipient_label: 'Synthetic',
          subject: null,
          body: 'Review the records.',
        }),
      },
      f.env,
    );
    expect(response.status).toBe(403);
    expect(f.a.prepare('SELECT COUNT(*) AS n FROM outbound_draft').get()).toMatchObject({ n: 0 });
  } finally {
    f.close();
  }
});
it('tool request bodies exceeding the configured cap are rejected before execution', async () => {
  const f = await toolFixture();
  try {
    const response = await app.request(
      '/api/tools/createOutboundDraft',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body: 'x'.repeat(65536) }),
      },
      f.env,
    );
    expect(response.status).toBe(413);
    expect(f.a.prepare('SELECT COUNT(*) AS n FROM tool_invocation').get()).toMatchObject({ n: 0 });
  } finally {
    f.close();
  }
});
