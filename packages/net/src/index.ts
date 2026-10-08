import { AppError, assert } from '../../core/src/index';
export type FetchPurpose =
  | { kind: 'presence' | 'brief'; allowedHost: string }
  | { kind: 'connector'; hosts: string[]; tokenUrls: string[] }
  | { kind: 'dns' }
  | { kind: 'access'; allowedHost: string };
export const messagingDenylist = [
  'graph.facebook.com',
  'api.telegram.org',
  'api.sendgrid.com',
  'api.mailgun.net',
  'api.postmarkapp.com',
  'api.resend.com',
  'email.us-east-1.amazonaws.com',
];
export function isPublicAddress(address: string): boolean {
  const a = address.replace(/^\[|\]$/g, '').toLowerCase();
  if (a.includes(':'))
    return (
      /^[23][0-9a-f]{3}:/.test(a) &&
      !a.startsWith('2001:db8:') &&
      !a.startsWith('2002:') &&
      !a.startsWith('2001:0:')
    );
  const v = a.split('.').map(Number);
  if (v.length !== 4 || v.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  const [x = 0, y = 0] = v;
  return !(
    x === 0 ||
    x === 10 ||
    x === 127 ||
    x >= 224 ||
    (x === 169 && y === 254) ||
    (x === 172 && y >= 16 && y <= 31) ||
    (x === 192 && (y === 168 || y === 0 || y === 2)) ||
    (x === 100 && y >= 64 && y <= 127) ||
    (x === 198 && (y === 18 || y === 19 || y === 51)) ||
    (x === 203 && y === 0)
  );
}
export interface NetDependencies {
  transport: typeof fetch;
  resolve: (host: string) => Promise<string[]>;
}
async function resolve(host: string): Promise<string[]> {
  const responses = await Promise.all(
    ['A', 'AAAA'].map(async (type) => {
      const response = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
        {
          headers: { accept: 'application/dns-json' },
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        },
      );
      assert(response.ok, 'EGRESS_DENIED', 502);
      const body = (await response.json()) as {
        Status: number;
        Answer?: { type: number; data: string }[];
      };
      assert(body.Status === 0, 'EGRESS_DENIED', 502);
      return (body.Answer ?? []).filter((x) => x.type === 1 || x.type === 28).map((x) => x.data);
    }),
  );
  return responses.flat();
}
export async function safeFetch(
  purpose: FetchPurpose,
  url: string,
  init: RequestInit = {},
  deps: NetDependencies = { transport: fetch, resolve },
): Promise<Response> {
  let current = new URL(url);
  const method = (init.method ?? 'GET').toUpperCase();
  for (let hop = 0; hop <= 3; hop++) {
    const host = current.hostname.toLowerCase();
    const allowed =
      purpose.kind === 'dns'
        ? ['cloudflare-dns.com']
        : purpose.kind === 'connector'
          ? purpose.hosts
          : [purpose.allowedHost];
    const denied = messagingDenylist.some((h) => host === h || host.endsWith(`.${h}`));
    if (
      current.protocol !== 'https:' ||
      current.username ||
      current.password ||
      (current.port && current.port !== '443') ||
      !allowed.includes(host) ||
      denied
    )
      throw new AppError('EGRESS_DENIED', 403);
    if (
      method !== 'GET' &&
      !(
        method === 'POST' &&
        purpose.kind === 'connector' &&
        purpose.tokenUrls.includes(current.href)
      )
    )
      throw new AppError('EGRESS_DENIED', 403);
    const addresses = /^[\d.]+$|:/.test(host) ? [host] : await deps.resolve(host);
    assert(addresses.length > 0 && addresses.every(isPublicAddress), 'EGRESS_DENIED', 403);
    const response = await deps.transport(current.href, {
      ...init,
      method,
      redirect: 'manual',
      signal: init.signal ?? AbortSignal.timeout(10000),
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    assert(location && hop < 3 && method === 'GET', 'EGRESS_DENIED', 403);
    current = new URL(location, current);
  }
  throw new AppError('EGRESS_DENIED', 403);
}
// Browser requests are same-origin only and carry the anti-CSRF cookie value.
export async function apiRequest<T>(route: string, body?: unknown, method?: string): Promise<T> {
  assert(/^\/(api|staff)\//.test(route), 'INVALID_ROUTE');
  const csrf = globalThis.document?.cookie
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith('__Host-hl_csrf='))
    ?.slice('__Host-hl_csrf='.length);
  const response = await fetch(route, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(csrf ? { 'x-csrf-token': csrf } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = (await response.json()) as T & { error?: { code: string } };
  if (!response.ok) throw new AppError(result.error?.code ?? 'REQUEST_FAILED', response.status);
  return result;
}
