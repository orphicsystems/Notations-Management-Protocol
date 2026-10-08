import { it, expect } from 'vitest';
import app from '../src/index';
it('GET /health returns ok for jobs', async () => {
  const res = await app.request('/health');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, worker: 'jobs', version: '0.1.0' });
});
