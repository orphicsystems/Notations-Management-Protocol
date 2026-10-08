# WO-004: Authentication, sessions and roles

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-004 | v1, launch-critical | M0 | WO-003 | one session (split after step 4 if needed) |

## Goal
Staff authenticate through Cloudflare Access plus a platform staff session; clients authenticate with passkeys (TOTP fallback) after redeeming a single-use invite code. Sessions are server-side and produce the only valid `TenantContext`. Every route declares its allowed roles; everything else is denied.

## Context and dependencies
- Read: `ARCHITECTURE.md` §5.3, §12.1, §12.2; `DATA-MODEL.md` §4.4, §4.5; `PREAMBLE.md` §4.
- Uses `contextFromSession` and `staffContext` from WO-003.

## Scope
**In:** `packages/auth`: Access JWT verification (`jose`, JWKS cached), staff session, client invite redemption, passkey registration and login (`@simplewebauthn/server`), TOTP fallback, session cookies, idle and absolute expiry, CSRF, step-up, RBAC policy and `requireRoles()` middleware; tenant switching endpoints; operator assignment checks; break-glass request object (approval wiring in WO-012); login UI pages in `apps/web`; ADR-0007.
**Out:** email login of any kind (none in v1); SSO; client sub-roles beyond viewer and owner.

## Files and modules to create
- `packages/auth/src/access.ts`, `session.ts`, `cookies.ts`, `csrf.ts`, `stepup.ts`, `passkeys.ts`, `totp.ts`, `invites.ts`, `rbac.ts`, `middleware.ts`, `index.ts`
- `infra/migrations/control/0002_auth.sql` if any auth columns were missing from 0001
- `workers/api/src/routes/auth.ts` (`POST /api/auth/invite/redeem`, `POST /api/auth/passkey/register/options|verify`, `POST /api/auth/passkey/login/options|verify`, `POST /api/auth/totp/verify`, `POST /api/auth/stepup/options|verify`, `POST /api/auth/logout`, `GET /api/session`, `POST /api/session/tenant`)
- `workers/console/src/routes/auth.ts` (`GET /staff/session`, `POST /staff/session/tenant`, `POST /staff/auth/stepup/options|verify`, `POST /staff/invites` for client invites)
- `apps/web/src/pages/{Login,Redeem}.tsx`
- `tests/auth/*.test.ts`
- `docs/adr/0007-auth-model.md`

## Interfaces and types
```ts
export interface VerifiedSession { sessionId: Id<'ses'>; userId: Id<'usr'>; kind: 'client'; activeTenantId: Id<'ten'> | null; roles: Role[]; stepUpAt: string | null; }
export interface VerifiedStaffSession { sessionId: Id<'ses'>; userId: Id<'usr'>; kind: 'staff'; accessSub: string; roles: ('operator' | 'founder' | 'admin')[]; activeTenantId: Id<'ten'> | null; stepUpAt: string | null; }

export type Action =
  | 'dashboard.read' | 'decision.act' | 'connector.manage' | 'csv.upload' | 'dashboard.configure'
  | 'draft.create' | 'approval.decide' | 'draft.release' | 'export.request' | 'deletion.request'
  | 'deletion.execute' | 'consent.manage' | 'presence.run' | 'invite.create' | 'tenant.provision'
  | 'audit.read' | 'breakglass.request';
export function can(principal: VerifiedSession | VerifiedStaffSession, action: Action, tenantId: Id<'ten'>, deps: { isAssigned(userId: Id<'usr'>, t: Id<'ten'>): Promise<boolean>; hasBreakGlass(userId: Id<'usr'>, t: Id<'ten'>): Promise<boolean> }): Promise<boolean>;
export function requireRoles(action: Action, opts?: { stepUp?: boolean }): MiddlewareHandler; // 404 for unassigned tenant data, 401 unauthenticated, 403 only for role-level denials on non-tenant resources
export const STEP_UP_WINDOW_S = 300;
export const SESSION_ABSOLUTE_S = 8 * 3600;
export const SESSION_IDLE_S = 30 * 60;
```
The policy table in `rbac.ts` must match `ARCHITECTURE.md` §12.2 exactly; a test compares them.

## Steps
1. Access JWT verification: header `Cf-Access-Jwt-Assertion`, audience `ACCESS_AUD`, issuer `https://<ACCESS_TEAM_DOMAIN>`; local dev uses a test JWKS generated at test time.
2. Sessions: random 32-byte token in cookie `__Host-hl_session`; SHA-256 stored; idle and absolute expiry; rotation on login and step-up.
3. CSRF double-submit: `__Host-hl_csrf` cookie plus `x-csrf-token` header on all non-GET routes.
4. Invites: console creates code (shown once), client redeems, registers a passkey, membership created.
5. Passkeys and TOTP fallback; step-up via fresh passkey assertion.
6. RBAC table and middleware; operator assignment checks; tenant switch endpoints (membership or assignment verified; audited).
7. Login pages; copy in `packages/ui/src/copy/en.ts`.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/auth/access.test.ts` › `console rejects requests without a valid Access JWT`
- [ ] `tests/auth/access.test.ts` › `console rejects JWT with wrong audience or expired`
- [ ] `tests/auth/session.test.ts` › `session expires after 30 minutes idle and 8 hours absolute`
- [ ] `tests/auth/session.test.ts` › `cookie is HttpOnly, Secure, SameSite=Strict, __Host- prefixed`
- [ ] `tests/auth/csrf.test.ts` › `state-changing request without csrf token is rejected`
- [ ] `tests/auth/invite.test.ts` › `invite code is single use and expires after 7 days`
- [ ] `tests/auth/stepup.test.ts` › `approval route rejects step-up older than 5 minutes`
- [ ] `tests/auth/rbac.test.ts` › `policy table matches ARCHITECTURE 12.2`
- [ ] `tests/auth/rbac.test.ts` › `operator cannot approve outbound`
- [ ] `tests/auth/rbac.test.ts` › `unassigned operator gets 404 on every tenant route`
- [ ] `tests/auth/rbac.test.ts` › `admin without break-glass cannot read tenant data`
- [ ] `tests/auth/tenant-switch.test.ts` › `client cannot switch to a tenant without membership and attempt is audited`
- [ ] `tests/auth/tenant-switch.test.ts` › `user from creator deployment cannot log in to hushline deployment`
- [ ] `tests/auth/no-email.test.ts` › `no auth route sends or queues email`

## Security and privacy notes
- Client users have no email column; display label only.
- Rate-limit login and redeem endpoints (Workers Rate Limiting binding or a D1 counter): 10 attempts per 15 minutes per IP and per invite (ASSUMED).
- Never log session tokens, invite codes or TOTP secrets.

## Definition of done
Global definition, plus: `docs/runbooks/staff-access.md` explains how the Chairman configures the Access application (the coder does not configure it).

## Report to return
`PREAMBLE.md` §9, plus: the implemented RBAC table; the rate-limit approach; how local development simulates Access.
