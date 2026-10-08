import { it, expect, vi } from 'vitest';
import {
  safeFetch,
  isPublicAddress,
  messagingDenylist,
  type NetDependencies,
} from '../packages/net/src/index';
const deps = (): NetDependencies => ({
  transport: vi.fn(async () => new Response('ok')) as unknown as typeof fetch,
  resolve: async () => ['93.184.216.34'],
});
it.each([
  '127.0.0.1',
  '10.1.1.1',
  '172.16.0.1',
  '192.168.1.2',
  '169.254.169.254',
  '100.64.0.1',
  '0.0.0.0',
  '[::1]',
  'fc00::1',
  'fe80::1',
  '::ffff:127.0.0.1',
])('rejects non-public address %s', (ip) => expect(isPublicAddress(ip)).toBe(false));
it('rejects plain http and hosts not on the purpose allowlist', async () => {
  await expect(
    safeFetch({ kind: 'presence', allowedHost: 'example.test' }, 'http://example.test', {}, deps()),
  ).rejects.toThrow('EGRESS_DENIED');
  await expect(
    safeFetch({ kind: 'presence', allowedHost: 'example.test' }, 'https://other.test', {}, deps()),
  ).rejects.toThrow('EGRESS_DENIED');
});
it('rejects DNS answers pointing to private addresses', async () => {
  const d = deps();
  d.resolve = async () => ['10.0.0.1'];
  await expect(
    safeFetch({ kind: 'presence', allowedHost: 'example.test' }, 'https://example.test', {}, d),
  ).rejects.toThrow('EGRESS_DENIED');
  expect(d.transport).not.toHaveBeenCalled();
});
it('re-checks every redirect hop', async () => {
  const d = deps();
  d.transport = vi.fn(
    async () => new Response(null, { status: 302, headers: { location: 'https://evil.test' } }),
  ) as unknown as typeof fetch;
  await expect(
    safeFetch({ kind: 'presence', allowedHost: 'example.test' }, 'https://example.test', {}, d),
  ).rejects.toThrow('EGRESS_DENIED');
  expect(d.transport).toHaveBeenCalledTimes(1);
});
it.each(messagingDenylist)('always denies messaging host %s', async (host) => {
  const d = deps();
  await expect(
    safeFetch({ kind: 'presence', allowedHost: host }, 'https://' + host, {}, d),
  ).rejects.toThrow('EGRESS_DENIED');
  expect(d.transport).not.toHaveBeenCalled();
});
it('POST is restricted to exact connector token endpoints', async () => {
  const d = deps();
  await expect(
    safeFetch(
      { kind: 'connector', hosts: ['example.test'], tokenUrls: ['https://example.test/token'] },
      'https://example.test/data',
      { method: 'POST' },
      d,
    ),
  ).rejects.toThrow();
  const r = await safeFetch(
    { kind: 'connector', hosts: ['example.test'], tokenUrls: ['https://example.test/token'] },
    'https://example.test/token',
    { method: 'POST' },
    d,
  );
  expect(r.status).toBe(200);
});
