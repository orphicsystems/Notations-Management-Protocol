# WO-027: MCP authorization: OAuth 2.1, per-client grants, scopes, tenant binding, revocation

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-027 | MCP phase | M4a | WO-026, WO-004, WO-012, WO-021 | two sessions |

## Goal
Make our platform the OAuth 2.1 authorization server for both MCP servers. Every connection is a per-client, per-tenant, per-user grant that the Founder approves. Tokens are audience-bound and stored hashed. Lifetimes mirror the session rules, revocation works on the next call, and the tenant is fixed at consent.

## Context and dependencies
- Read: `MCP.md` §2.2, §3 (OAuth store), §5 (all); `ARCHITECTURE.md` §5.3, §12; `DATA-MODEL.md` §4.5, §4.12, §4.25; WO-004 (passkeys, step-up), WO-012 (approval requests).
- Re-verify the MCP authorization specification at build time and cite the revision in ADR-0023.

## Scope
**In:**
- Authorization server endpoints in `workers/api`:
  - RFC 8414 metadata.
  - `/oauth/authorize`: passkey sign-in and consent screen. Client_owner only, with step-up.
  - `/oauth/token`: code exchange and refresh rotation.
  - `/oauth/revoke`.
- Protected Resource Metadata (RFC 9728) on both MCP workers, with a 401 challenge.
- PKCE S256 and `resource` (RFC 8707) required; exact redirect URIs; `state`.
- Control tables `mcp_client_app`, `mcp_grant`, `mcp_token`, `mcp_auth_code`.
- Approval kind `mcp_access`: no token issues before Founder approval.
- Lifetimes and revocation triggers per `MCP.md` §5.2.
- `packages/mcp-auth`: a `BearerVerifier` that checks audience, scope, expiry and grant status on every request with no cache.
- Sealed factories `contextFromMcpGrant` and `briefContextFromGrant` in `tenant-db`.
- Portal **Connected assistants** page (list, status, revoke) and console grants page (list, approve, revoke, disable client app).
- Admin creation of `mcp_client_app` behind Founder approval.
- ADR-0023.

**Out:**
- Dynamic Client Registration and Client ID Metadata Documents (v2).
- KV storage.
- Staff grants.
- Viewer grants (Q-41).
- The Client MCP gates themselves (WO-033). This work order calls `assertClientMcpGates` as a stub that returns `GATE_NOT_MET` until WO-033 lands.

## Files and modules to create
- `workers/api/src/routes/oauth/{metadata.ts,authorize.ts,token.ts,revoke.ts,consent-ui.ts}`, `apps/web/src/pages/ConnectedAssistants.tsx`
- `workers/console/src/routes/mcp-grants.ts`, `apps/console/src/pages/McpGrants.tsx`
- `packages/mcp-auth/src/{verify.ts,tokens.ts,pkce.ts,scopes.ts,lifetimes.ts,revoke.ts,index.ts}`
- `packages/tenant-db/src/context/{fromMcpGrant.ts,briefFromGrant.ts}`
- `infra/migrations/control/00NN_mcp_oauth.sql`
- `tests/mcp/{auth.test.ts,authz.test.ts,refresh.test.ts,revoke.test.ts,consent.test.ts}`
- `docs/adr/0023-mcp-authorization.md`

## Interfaces and types
```ts
export type McpScope = 'brief:read' | 'client:read' | 'client:draft';
export type GrantStatus = 'pending_approval' | 'active' | 'revoked' | 'rejected' | 'expired';
export interface VerifiedGrant {
  grantId: Id<'mgr'>; product: 'brief' | 'client'; audience: string;
  tenantId: Id<'ten'>; userId: Id<'usr'>; clientAppId: Id<'mca'>; scopes: McpScope[];
}
export const MCP_LIFETIMES = { accessSeconds: 600, familyAbsoluteSeconds: 28800, familyIdleSeconds: 1800, grantReconsentDays: 90 } as const; // ASSUMED, config
export type RevokeReason = 'owner' | 'founder' | 'user_disabled' | 'membership_removed' | 'role_changed' | 'logout_everywhere'
  | 'tenant_status' | 'capability_lost' | 'flag_off' | 'gate_lapsed' | 'consent_withdrawn' | 'client_app_disabled' | 'refresh_reuse';
export function contextFromMcpGrant(env: Env, g: VerifiedGrant): Promise<TenantContext>;   // actor mcp_client; re-checks membership, tenant status, capability, flags, consents
export function briefContextFromGrant(env: Env, g: VerifiedGrant): Promise<BriefContext>;  // no tenant store; licensed niche ids only
```

## Steps
1. Write the tables and migrations, then token generation and hashing (256-bit random; SHA-256 at rest; constant-time compare).
2. Build the metadata endpoints and the authorize flow. At consent the owner signs in, passes step-up, picks one tenant they own (server-side membership check), sees the scopes and the acknowledgement, and declares the vendor region. The grant is created as `pending_approval`, along with an `approval_request` of kind `mcp_access`.
3. Founder approval in the console (step-up) activates the grant. The code exchange then issues tokens bound to the audience.
4. Build the verifier: a bearer header only, audience equal to the canonical URI, a grant-row read on every call, scope checks, and the context factories.
5. Add refresh rotation with family tracking and reuse detection. Implement the idle and absolute limits and 90-day re-consent.
6. Wire the revocation triggers to the existing user, membership, session, tenant-status and capability events.
7. Build the portal and console pages and write ADR-0023.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/auth.test.ts` › `no token returns 401 with resource_metadata challenge`
- [ ] `tests/mcp/auth.test.ts` › `brief-audience token at Client MCP returns 401 and is audited`
- [ ] `tests/mcp/auth.test.ts` › `token in query string or cookie session alone is rejected`
- [ ] `tests/mcp/auth.test.ts` › `authorize without S256, resource or a registered redirect uri is rejected`
- [ ] `tests/mcp/auth.test.ts` › `dynamic client registration endpoint does not exist`
- [ ] `tests/mcp/consent.test.ts` › `consent requires client_owner with step-up and binds exactly one owned tenant`
- [ ] `tests/mcp/consent.test.ts` › `viewer cannot create a grant`
- [ ] `tests/mcp/consent.test.ts` › `no token issues before founder approves mcp_access`
- [ ] `tests/mcp/authz.test.ts` › `client:read grant calling the draft tool gets insufficient_scope and the tool is not listed`
- [ ] `tests/mcp/authz.test.ts` › `tenant comes from the grant row; tenant header is ignored and audited`
- [ ] `tests/mcp/refresh.test.ts` › `refresh rotates and a reused refresh token revokes the family`
- [ ] `tests/mcp/refresh.test.ts` › `family ends after 8 hours absolute or 30 minutes idle`
- [ ] `tests/mcp/revoke.test.ts` › `revoked grant fails on the next call even with an unexpired access token`
- [ ] `tests/mcp/revoke.test.ts` › `membership removal, tenant suspension and capability loss revoke the grant family`
- [ ] `tests/mcp/revoke.test.ts` › `tenant deletion revokes all grants first`
- [ ] `tests/secrets/residue.test.ts` › `authorization header and tool arguments never appear in logs or audit`

## Security and privacy notes
- Tokens are never logged, never echoed in errors and never stored in plain form. The audit field is `grant_id`.
- No token passthrough. The MCP workers have no fetch purpose.
- The consent screen carries no third-party scripts and uses a strict CSP, like the portal.
- Pending grants expire after 7 days (approval expiry, Q-31).

## Definition of done
Global definition, plus: ADR-0023 documents the store choice (control D1, no KV) and lifetimes; `docs/mcp.md` has the grant lifecycle diagram.

## Report to return
`PREAMBLE.md` §9, plus: specification revision checked; lifetimes configured; list of revocation triggers wired with their test names.
