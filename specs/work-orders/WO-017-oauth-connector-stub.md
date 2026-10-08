# WO-017: OAuth connector framework with a fake provider

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-017 | v1, launch-critical | M2 | WO-006, WO-007 | one session |

## Goal
Client-authorized, read-only OAuth connections: authorization code flow with PKCE and `state`, exact redirect allowlist, encrypted tokens, refresh, revocation, incremental sync with cursors, rate-limit handling, and schema-drift detection, proven end to end against a fake provider. The first real provider is chosen separately (Q-4).

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.1, §8, §12.3, §12.4; `DATA-MODEL.md` §4.6.

## Scope
**In:** `packages/connectors/src/oauth/*` (flow, PKCE, state, token exchange, refresh, revoke, sync loop, token bucket); `fake-provider` manifest and mock server in `packages/test-utils`; routes to start and complete authorization; reconnect and revoke; `connector_write_scope` approval required for any scope beyond the manifest's read scopes (none requested in v1); hourly sync scheduling; meters.
**Out:** any real provider manifest (separate work order after Q-4); webhooks (v2); write-back (never in v1).

## Files and modules to create
- `packages/connectors/src/oauth/{flow.ts,pkce.ts,state.ts,tokens.ts,sync.ts,ratelimit.ts,drift.ts,revoke.ts}`
- `packages/connectors/manifests/fake-provider@1.json`
- `packages/test-utils/src/fakeProvider/{server.ts,data.json}` (synthetic objects)
- `workers/api/src/routes/oauth.ts` (`POST /api/connectors/oauth/:provider/start`, `GET /api/connectors/oauth/callback`, `POST /api/connectors/:id/revoke`, `POST /api/connectors/:id/reconnect`)
- `workers/jobs/src/handlers/connectorSync.ts`
- `tests/oauth/*.test.ts`
- `docs/connectors-oauth.md` (how to add a real provider: manifest, scopes, field allowlist, review checklist)

## Interfaces and types
```ts
export interface OAuthManifest extends ConnectorManifest {
  kind: 'oauth';
  authorizeUrl: string; tokenUrl: string; revokeUrl?: string;
  redirectPaths: string[];            // exact match against the deployment's origin
  readScopes: string[];               // only these may be requested
  pagination: 'cursor' | 'page' | 'since';
  rateLimit: { requestsPerMinute: number }; // bucket set to 80% of this (ASSUMED)
  objectEndpoints: Record<RecordType, string>;
}
export interface OAuthState { tenantId: Id<'ten'>; sessionId: Id<'ses'>; provider: string; codeVerifierRef: string; nonce: string; expiresAt: string } // stored server-side; the state param is an opaque random id
export function startAuthorization(ctx: TenantContext, provider: string): Promise<{ redirectUrl: string }>;
export function completeAuthorization(ctx: TenantContext, query: URLSearchParams): Promise<Id<'con'>>;
export function syncConnector(ctx: TenantContext, connectorId: Id<'con'>): Promise<{ received: number; written: number; cursorAfter: string | null; status: 'ok' | 'partial' | 'failed' }>;
```
Rules: state single-use, 10-minute expiry, bound to session and tenant; callback validates exact redirect, state, returned scopes ⊆ requested read scopes (broader → reject and revoke); tokens only in the vault; cursor saved only after the batch commits; `401` → stop, purge tokens, `disconnected`, staff and client notification; `429` honours `Retry-After`; unknown or missing required fields from the provider → SCHEMA_FAIL for that run, never empty data; one sync per connector at a time (`SyncLock`).

## Steps
1. PKCE (S256) and server-side state store (control D1 table `oauth_state`, purged hourly).
2. Fake provider: authorize, token, refresh, revoke, paginated objects endpoint, configurable 401, 429 with Retry-After, schema drift mode.
3. Sync loop with token bucket, cursor handling, normalisation via the WO-007 pipeline.
4. Revoke: provider revoke endpoint (allowed by egress policy for that provider), purge, status `revoked`.
5. Meters: `sync_runs`, `connectors_active`.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/oauth/callback.test.ts` › `callback with bad state is rejected`
- [ ] `tests/oauth/callback.test.ts` › `unlisted redirect is rejected`
- [ ] `tests/oauth/callback.test.ts` › `broader scopes than requested are rejected and revoked`
- [ ] `tests/oauth/callback.test.ts` › `state is single use and expires after 10 minutes`
- [ ] `tests/oauth/tokens.test.ts` › `tokens never appear in API responses or logs`
- [ ] `tests/oauth/sync.test.ts` › `cursor is saved only after the batch commits`
- [ ] `tests/oauth/sync.test.ts` › `a 429 with Retry-After is honoured`
- [ ] `tests/oauth/sync.test.ts` › `401 during a run stops sync, purges tokens and marks the connector disconnected`
- [ ] `tests/oauth/revoke.test.ts` › `revoking a connector stops sync within one run and purges cached tokens`
- [ ] `tests/oauth/drift.test.ts` › `provider schema drift is SCHEMA_FAIL, not empty data`
- [ ] `tests/oauth/scopes.test.ts` › `write scopes cannot be requested without connector_write_scope founder approval`
- [ ] `tests/oauth/lock.test.ts` › `only one sync per connector runs at a time`

## Security and privacy notes
- Only `client_owner` (own tenant) or `founder` may connect; operators may not (client authorizes).
- Client secrets for real providers will be Workers secrets named `OAUTH_<PROVIDER>_CLIENT_SECRET`; the fake provider uses a test-time value.

## Definition of done
Global definition, plus: `docs/connectors-oauth.md` includes the review checklist for any new provider (read scopes only, field allowlist, data classes, rate limits, revoke endpoint, terms reviewed).

## Report to return
`PREAMBLE.md` §9, plus: sequence of HTTP calls in the fake end-to-end test.
