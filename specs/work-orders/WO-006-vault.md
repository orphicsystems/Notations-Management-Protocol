# WO-006: Secrets handling and connector token vault

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-006 | v1, launch-critical | M0 | WO-003, WO-005 | one session |

## Goal
Envelope encryption for everything sensitive a tenant owns: a per-tenant data key (DEK) wrapped by a versioned master key (KEK) held as a Workers secret, used to encrypt connector tokens and every R2 object. Add the secret-residue check that proves no seeded secret ends up in logs, D1, R2 or queues.

## Context and dependencies
- Read: `ARCHITECTURE.md` §12.3; `DATA-MODEL.md` §4.2 (`wrapped_dek`), §4.6 (`connector_token`); `PREAMBLE.md` §4.5-§4.6.
- Replaces the identity `BlobCipher` from WO-003.

## Scope
**In:** `packages/vault` (WebCrypto AES-256-GCM; AES-KW or AES-GCM wrapping of DEKs), DEK generation at provisioning, KEK versioning and rewrap script, token put/get/purge API usable only from `packages/connectors`, R2 object encryption in `TenantBlobStore`, `pnpm secrets:residue`, rotation runbook, ADR-0009.
**Out:** OAuth flows (WO-017); customer-managed keys and per-record keys (v2).

## Files and modules to create
- `packages/vault/src/kek.ts`, `dek.ts`, `aead.ts`, `tokens.ts`, `blobCipher.ts`, `index.ts`
- `infra/scripts/rewrap-deks.ts` (prints actions; executes only with `--execute` and confirmation)
- `scripts/secrets-residue.ts`
- `tests/vault/*.test.ts`, `tests/secrets/residue.test.ts`
- `docs/adr/0009-envelope-encryption.md`, `docs/runbooks/rotate-secrets.md`

## Interfaces and types
```ts
export interface Kek { version: number; key: CryptoKey }
export function loadKeks(env: Env): Kek[]; // VAULT_KEK_V1..Vn, base64 32 bytes; throws if none
export function generateWrappedDek(kek: Kek): Promise<{ wrapped: Uint8Array; kekVersion: number }>;
export function unwrapDek(env: Env, wrapped: Uint8Array, kekVersion: number): Promise<CryptoKey>;

export interface TokenVault {
  put(ctx: TenantContext, connectorId: Id<'con'>, kind: 'access' | 'refresh', plaintext: string, expiresAt?: string): Promise<Id<'tok'>>;
  get(ctx: TenantContext, connectorId: Id<'con'>, kind: 'access' | 'refresh'): Promise<string | null>; // callable only from packages/connectors (lint rule)
  purge(ctx: TenantContext, connectorId: Id<'con'>): Promise<number>;
}
// AAD = utf8(`${tenantId}|${connectorId}|${kind}`); 12-byte random IV per encryption
export interface BlobCipher { encrypt(ctx: TenantContext, bytes: Uint8Array): Promise<Uint8Array>; decrypt(ctx: TenantContext, bytes: Uint8Array): Promise<Uint8Array>; }
```
Ciphertext format: `version(1 byte) | iv(12) | ciphertext+tag`.

## Steps
1. Implement KEK loading and DEK wrap/unwrap; cache unwrapped DEKs per request only (never in global scope across requests).
2. Token vault on the tenant `connector_token` table; add an ESLint rule `vault-get-only-in-connectors`.
3. Swap `BlobCipher` into `TenantBlobStore`; content hash is computed on plaintext (for content addressing) and stored; object is ciphertext.
4. `secrets:residue`: seeds synthetic secrets (fake tokens, fake KEK) during the test run, then scans Miniflare D1 files, R2 mock contents, captured logs and captured queue messages; fails on any hit.
5. Rewrap script and runbook.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/vault/tokens.test.ts` › `stored token is ciphertext, not plaintext`
- [ ] `tests/vault/tokens.test.ts` › `decryption with another tenant DEK fails`
- [ ] `tests/vault/tokens.test.ts` › `decryption with wrong AAD connector id fails`
- [ ] `tests/vault/tokens.test.ts` › `purge removes all tokens for a connector`
- [ ] `tests/vault/blob.test.ts` › `R2 objects are encrypted and decrypt only in the owning tenant`
- [ ] `tests/vault/kek.test.ts` › `rewrap to a new KEK version keeps tokens readable`
- [ ] `tests/vault/kek.test.ts` › `null wrapped_dek makes tenant data unreadable`
- [ ] `tests/vault/lint.test.ts` › `TokenVault.get outside packages/connectors is a lint error`
- [ ] `tests/secrets/residue.test.ts` › `seeded synthetic secrets never appear in logs, D1, R2 or queue messages`

## Security and privacy notes
- KEKs only in Workers secrets and the local `.dev.vars`. Never log key material, IVs with plaintext, or decrypted tokens.
- Tokens never returned by any API route.

## Definition of done
Global definition, plus: `pnpm verify` includes `secrets:residue`.

## Report to return
`PREAMBLE.md` §9, plus: ciphertext format; KEK rotation steps as written in the runbook.
