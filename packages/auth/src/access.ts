import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from 'jose';
import { assert } from '../../core/src/index';
import { safeFetch } from '../../net/src/index';
import type { Env } from '../../tenant-db/src/index';
export async function verifyAccess(env: Env, request: Request) {
  const token = request.headers.get('cf-access-jwt-assertion');
  assert(token && env.ACCESS_AUD && env.ACCESS_TEAM_DOMAIN, 'UNAUTHENTICATED', 401);
  const host = env.ACCESS_TEAM_DOMAIN;
  assert(/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(host), 'ACCESS_NOT_CONFIGURED', 503);
  const response = await safeFetch(
    { kind: 'access', allowedHost: host },
    'https://' + host + '/cdn-cgi/access/certs',
  );
  assert(response.ok, 'UNAUTHENTICATED', 401);
  const jwks = (await response.json()) as JSONWebKeySet;
  const result = await jwtVerify(token, createLocalJWKSet(jwks), {
    issuer: 'https://' + host,
    audience: env.ACCESS_AUD,
    algorithms: ['RS256'],
  });
  assert(result.payload.sub, 'UNAUTHENTICATED', 401);
  return result.payload.sub;
}
