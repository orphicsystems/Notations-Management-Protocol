import { Hono } from 'hono';
import { z } from 'zod';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { assert, newId, nowIso, randomToken, sha256 } from '../../../packages/core/src/index';
import {
  authenticate,
  assertCsrf,
  createSession,
  rateLimit,
  readCookie,
  sessionCookie,
} from '../../../packages/auth/src/index';
import { controlStore, type Env } from '../../../packages/tenant-db/src/index';
interface Challenge {
  id: string;
  challenge: string;
  purpose: string;
  user_id: string | null;
  session_id: string | null;
  invite_id: string | null;
}
export const authRoutes = new Hono<{ Bindings: Env }>();
const expiry = () => new Date(Date.now() + 300000).toISOString();
function origin(env: Env) {
  assert(typeof env.APP_ORIGIN === 'string', 'AUTH_NOT_CONFIGURED', 503);
  return env.APP_ORIGIN;
}
authRoutes.post('/passkey/login/options', async (c) => {
  assert(c.req.header('origin') === origin(c.env), 'ORIGIN_REJECTED', 403);
  await rateLimit(c.env, c.req.header('cf-connecting-ip') ?? 'local');
  const options = await generateAuthenticationOptions({
    rpID: new URL(origin(c.env)).hostname,
    userVerification: 'required',
  });
  const id = randomToken();
  await controlStore(c.env).run(
    'INSERT INTO auth_challenge(id,challenge,purpose,expires_at) VALUES(?,?,?,?)',
    await sha256(id),
    options.challenge,
    'login',
    expiry(),
  );
  c.header(
    'Set-Cookie',
    '__Host-hl_challenge=' + id + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=300',
  );
  return c.json(options);
});
authRoutes.post('/passkey/login/verify', async (c) => {
  assert(c.req.header('origin') === origin(c.env), 'ORIGIN_REJECTED', 403);
  await rateLimit(c.env, c.req.header('cf-connecting-ip') ?? 'local');
  const response = await c.req.json<AuthenticationResponseJSON>();
  assert(response && typeof response.id === 'string', 'INVALID_INPUT', 422);
  const challengeToken = readCookie(c.req.raw, '__Host-hl_challenge');
  assert(challengeToken, 'INVALID_CHALLENGE', 401);
  const control = controlStore(c.env),
    hash = await sha256(challengeToken);
  const challenge = await control.first<Challenge>(
    'UPDATE auth_challenge SET used_at=? WHERE id=? AND purpose=? AND used_at IS NULL AND expires_at>? RETURNING *',
    nowIso(),
    hash,
    'login',
    nowIso(),
  );
  assert(challenge, 'INVALID_CHALLENGE', 401);
  const credential = await control.first<{
    id: string;
    user_id: string;
    public_key: ArrayBuffer;
    counter: number;
  }>(
    "SELECT p.* FROM passkey_credential p JOIN user u ON u.id=p.user_id WHERE p.credential_id=? AND u.brand=? AND u.status='active' AND u.kind='client'",
    response.id,
    c.env.BRAND,
  );
  assert(credential, 'UNAUTHENTICATED', 401);
  const verified = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge.challenge,
    expectedOrigin: origin(c.env),
    expectedRPID: new URL(origin(c.env)).hostname,
    credential: {
      id: response.id,
      publicKey: new Uint8Array(credential.public_key),
      counter: credential.counter,
    },
    requireUserVerification: true,
  });
  assert(verified.verified, 'UNAUTHENTICATED', 401);
  await control.run(
    'UPDATE passkey_credential SET counter=?,last_used_at=? WHERE id=?',
    verified.authenticationInfo.newCounter,
    nowIso(),
    credential.id,
  );
  const membership = await control.first<{ tenant_id: string }>(
    'SELECT tenant_id FROM membership WHERE user_id=? AND revoked_at IS NULL ORDER BY created_at LIMIT 1',
    credential.user_id,
  );
  assert(membership, 'UNAUTHENTICATED', 401);
  const session = await createSession(
    c.env,
    credential.user_id,
    'client',
    membership.tenant_id,
    true,
  );
  c.header('Set-Cookie', sessionCookie(session.token));
  c.header('Set-Cookie', '__Host-hl_csrf=' + session.csrf + '; Path=/; Secure; SameSite=Strict', {
    append: true,
  });
  return c.json({ ok: true });
});
authRoutes.post('/invite/redeem', async (c) => {
  assert(c.req.header('origin') === origin(c.env), 'ORIGIN_REJECTED', 403);
  await rateLimit(c.env, c.req.header('cf-connecting-ip') ?? 'local');
  const { code } = z.object({ code: z.string().min(20).max(200) }).parse(await c.req.json());
  const control = controlStore(c.env),
    invite = await control.first<{ id: string }>(
      'SELECT i.id FROM invite i JOIN tenant t ON i.tenant_id=t.id WHERE i.code_hash=? AND i.used_at IS NULL AND i.expires_at>? AND t.brand=?',
      await sha256(code),
      nowIso(),
      c.env.BRAND,
    );
  assert(invite, 'INVALID_INVITE', 401);
  const userId = newId('usr'),
    token = randomToken();
  const options = await generateRegistrationOptions({
    rpName: 'Hushline Management',
    rpID: new URL(origin(c.env)).hostname,
    userName: userId,
    userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  await control.run(
    'INSERT INTO auth_challenge(id,challenge,purpose,user_id,invite_id,expires_at) VALUES(?,?,?,?,?,?)',
    await sha256(token),
    options.challenge,
    'register',
    userId,
    invite.id,
    expiry(),
  );
  c.header(
    'Set-Cookie',
    '__Host-hl_challenge=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=300',
  );
  return c.json(options);
});
authRoutes.post('/passkey/register/verify', async (c) => {
  assert(c.req.header('origin') === origin(c.env), 'ORIGIN_REJECTED', 403);
  await rateLimit(c.env, c.req.header('cf-connecting-ip') ?? 'local');
  const response = await c.req.json<RegistrationResponseJSON>(),
    token = readCookie(c.req.raw, '__Host-hl_challenge');
  assert(token && response, 'INVALID_CHALLENGE', 401);
  const control = controlStore(c.env),
    challenge = await control.first<Challenge>(
      'UPDATE auth_challenge SET used_at=? WHERE id=? AND purpose=? AND used_at IS NULL AND expires_at>? RETURNING *',
      nowIso(),
      await sha256(token),
      'register',
      nowIso(),
    );
  assert(challenge?.user_id && challenge.invite_id, 'INVALID_CHALLENGE', 401);
  const verified = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge.challenge,
    expectedOrigin: origin(c.env),
    expectedRPID: new URL(origin(c.env)).hostname,
    requireUserVerification: true,
  });
  assert(verified.verified && verified.registrationInfo, 'UNAUTHENTICATED', 401);
  const credential = verified.registrationInfo.credential,
    userId = challenge.user_id,
    now = nowIso();
  await control.batch([
    {
      sql: "INSERT INTO user(id,brand,kind,display_label,created_at) SELECT ?,?,'client','Workspace member',? WHERE EXISTS(SELECT 1 FROM invite WHERE id=? AND used_at IS NULL AND expires_at>?)",
      params: [userId, c.env.BRAND, now, challenge.invite_id, now],
    },
    {
      sql: 'UPDATE invite SET used_at=?,used_by=? WHERE id=? AND used_at IS NULL AND expires_at>?',
      params: [now, userId, challenge.invite_id, now],
    },
    {
      sql: 'INSERT INTO membership(id,user_id,tenant_id,role,created_at) SELECT ?,?,tenant_id,role,? FROM invite WHERE id=? AND used_by=?',
      params: [newId('mem'), userId, now, challenge.invite_id, userId],
    },
    {
      sql: 'INSERT INTO passkey_credential(id,user_id,credential_id,public_key,counter,transports,created_at) VALUES(?,?,?,?,?,?,?)',
      params: [
        newId('pkc'),
        userId,
        credential.id,
        [...credential.publicKey],
        credential.counter,
        JSON.stringify(credential.transports ?? []),
        now,
      ],
    },
  ]);
  return c.json({ ok: true });
});
authRoutes.post('/logout', async (c) => {
  const session = await authenticate(c.env, c.req.raw);
  await assertCsrf(c.req.raw, session, origin(c.env));
  await controlStore(c.env).run('UPDATE session SET revoked_at=? WHERE id=?', nowIso(), session.id);
  c.header('Set-Cookie', sessionCookie('') + '; Max-Age=0');
  return c.json({ ok: true });
});
