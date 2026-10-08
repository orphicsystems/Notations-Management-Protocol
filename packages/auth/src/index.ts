import { AppError, assert, newId, nowIso, randomToken, sha256 } from '../../core/src/index';
import {
  controlStore,
  type Env,
  type VerifiedSession,
  type TenantContext,
} from '../../tenant-db/src/index';
import { policy, type Role } from '../../schema/src/index';
export const COOKIE_NAME = '__Host-hl_session';
export const sessionCookie = (token: string) =>
  `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${policy.sessionAbsoluteS}`;
export function readCookie(request: Request, name: string) {
  return (
    request.headers
      .get('cookie')
      ?.split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${name}=`))
      ?.slice(name.length + 1) ?? null
  );
}
export interface SessionRow {
  id: string;
  user_id: string;
  kind: 'client' | 'staff';
  active_tenant_id: string | null;
  step_up_at: string | null;
  csrf_secret_hash: string;
  absolute_expires_at: string;
  idle_expires_at: string;
  brand: string;
  access_subject: string | null;
}
export function assertSessionTime(
  s: Pick<SessionRow, 'absolute_expires_at' | 'idle_expires_at'>,
  now = Date.now(),
) {
  assert(
    Date.parse(s.absolute_expires_at) > now && Date.parse(s.idle_expires_at) > now,
    'UNAUTHENTICATED',
    401,
  );
}
export async function authenticate(env: Env, request: Request): Promise<VerifiedSession> {
  const token = readCookie(request, COOKIE_NAME);
  assert(token, 'UNAUTHENTICATED', 401);
  const store = controlStore(env);
  const row = await store.first<SessionRow>(
    "SELECT s.*,u.brand,u.access_subject FROM session s JOIN user u ON s.user_id=u.id WHERE s.token_hash=? AND s.revoked_at IS NULL AND u.status='active'",
    await sha256(token),
  );
  assert(row && row.brand === env.BRAND, 'UNAUTHENTICATED', 401);
  assertSessionTime(row);
  const roles: Role[] =
    row.kind === 'staff'
      ? (
          await store.all<{ role: Role }>(
            'SELECT role FROM staff_role WHERE user_id=? AND revoked_at IS NULL',
            row.user_id,
          )
        ).map((r) => r.role)
      : [];
  await store.run(
    'UPDATE session SET last_seen_at=?,idle_expires_at=? WHERE id=?',
    nowIso(),
    new Date(Date.now() + policy.sessionIdleS * 1000).toISOString(),
    row.id,
  );
  return { ...row, roles };
}
export async function createSession(
  env: Env,
  userId: string,
  kind: 'client' | 'staff',
  tenantId: string | null,
  steppedUp = false,
) {
  const token = randomToken(),
    csrf = randomToken(),
    id = newId('ses'),
    now = nowIso();
  await controlStore(env).run(
    'INSERT INTO session(id,token_hash,user_id,kind,active_tenant_id,created_at,last_seen_at,absolute_expires_at,idle_expires_at,step_up_at,csrf_secret_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    id,
    await sha256(token),
    userId,
    kind,
    tenantId,
    now,
    now,
    new Date(Date.now() + policy.sessionAbsoluteS * 1000).toISOString(),
    new Date(Date.now() + policy.sessionIdleS * 1000).toISOString(),
    steppedUp ? now : null,
    await sha256(csrf),
  );
  return { id, token, csrf };
}
export async function assertCsrf(request: Request, session: VerifiedSession, origin: string) {
  assert(request.headers.get('origin') === origin, 'CSRF_REJECTED', 403);
  const header = request.headers.get('x-csrf-token');
  assert(
    header &&
      header === readCookie(request, '__Host-hl_csrf') &&
      (await sha256(header)) === session.csrf_secret_hash,
    'CSRF_REJECTED',
    403,
  );
}
export function assertStepUp(s: Pick<VerifiedSession, 'step_up_at'>, now = Date.now()) {
  const at = Date.parse(s.step_up_at ?? '');
  assert(
    Number.isFinite(at) && now >= at && now - at <= policy.stepUpS * 1000,
    'STEP_UP_REQUIRED',
    403,
  );
}
const permissions: Record<string, readonly Role[]> = {
  'dashboard.read': ['client_viewer', 'client_owner', 'operator', 'founder', 'admin'],
  'csv.upload': ['client_owner', 'operator', 'founder'],
  'connector.manage': ['client_owner', 'founder'],
  'dashboard.configure': ['client_owner', 'operator', 'founder'],
  'decision.act': ['client_owner', 'operator', 'founder'],
  'draft.create': ['client_owner', 'operator', 'founder'],
  'approval.decide': ['founder'],
  'draft.release': ['founder'],
  'export.request': ['client_owner', 'founder'],
  'deletion.request': ['client_owner', 'founder'],
  'deletion.execute': ['admin'],
  'consent.manage': ['client_owner'],
  'presence.run': ['client_owner', 'operator', 'founder'],
  'report.create': ['operator', 'founder'],
  'audit.read': ['client_owner', 'operator', 'founder', 'admin'],
  'invite.create': ['client_owner', 'founder'],
};
export function authorize(ctx: TenantContext, action: string, stepUp = false) {
  assert(
    ctx.actor.roles.some((r) => permissions[action]?.includes(r)),
    'FORBIDDEN',
    403,
  );
  if (stepUp) assertStepUp(ctx.actor);
}
export async function rateLimit(env: Env, identifier: string) {
  const store = controlStore(env),
    key = await sha256(identifier),
    now = nowIso(),
    expiry = new Date(Date.now() + 900000).toISOString();
  const row = await store.first<{ attempts: number }>(
    'INSERT INTO auth_rate_limit(key_hash,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING attempts',
    key,
    expiry,
    now,
    now,
  );
  if (!row || row.attempts > 10) throw new AppError('RATE_LIMITED', 429);
}
