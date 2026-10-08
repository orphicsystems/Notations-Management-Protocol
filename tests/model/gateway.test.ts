import { it, expect, vi } from 'vitest';
import { callModel } from '../../packages/model-gateway/src/index';
import { fixture } from '../../packages/test-utils/src/database';
import { DataClass } from '../../packages/schema/src/enums';
it('model call without PIA approval throws and makes zero outbound requests', async () => {
  const f = await fixture(),
    network = vi.fn();
  vi.stubGlobal('fetch', network);
  try {
    await expect(
      callModel(f.env, {
        purpose: 'draft_assist',
        inputs: [{ text: 'synthetic', dataClass: 'client_customer_pi' }],
        tenantId: 'ten_demo_a',
      }),
    ).rejects.toThrow('MODEL_DISABLED');
    expect(network).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    f.close();
  }
});
it('model mode off refuses every call', async () => {
  const f = await fixture();
  try {
    for (const dataClass of DataClass.options)
      await expect(
        callModel(f.env, { purpose: 'brief_summary', inputs: [{ text: 'synthetic', dataClass }] }),
      ).rejects.toThrow('MODEL_DISABLED');
  } finally {
    f.close();
  }
});
