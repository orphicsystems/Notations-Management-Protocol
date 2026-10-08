# Local development

Requires Node 24.14+ (24.x) and pnpm 11.25.

## Interface previews

1. Run `pnpm install --frozen-lockfile`.
2. Run `pnpm dev` for the portal or `pnpm dev:console` for the staff preview.
3. Choose **Explore a sample workspace**. Preview actions use invented records in browser memory.

## Connected local portal

1. Run `pnpm dev:secrets`. This generates consistent development keys in ignored files without printing them. Existing keys are preserved.
2. Run `pnpm seed:local`. This applies migrations to four local D1 databases, provisions two synthetic tenants and creates a single-use invitation in ignored `.wrangler/local-invitation.txt`. It also resets local synthetic login counters for repeatable tests. It never uses `--remote`.
3. Run `pnpm dev:api` in one terminal and `pnpm dev` in another.
4. Open **http://localhost:5173**. Use localhost, not a numeric IP: WebAuthn requires a domain for its relying-party ID.
5. Read the invitation file locally and enter its code. Register a passkey, then sign in.
6. Under Connections, accept the local draft disclosure, add a CSV connection, and import synthetic payment records. Required mapped columns are `source_record_id`, `occurred_at` (ISO timestamp), and integer `amount_minor`; the current importer uses CAD.
7. Return to Overview to inspect the metric and its completeness.

Local mode uses actual Wrangler D1 and R2 emulation. It is not a deployed Cloudflare environment. The staff console remains a preview until staff onboarding and Access configuration are completed.

## Verification

Run `pnpm verify`. For browser checks, first install Chromium with `pnpm exec playwright install chromium`, then run `pnpm test:browser`. The browser command generates local secrets, seeds local D1, starts its development servers, and exercises both synthetic previews and the real local passkey/CSV/tool flow. The local API also hosts the Durable Object limiter; no separate jobs process is needed for local testing. Its WebAuthn credential is virtual and exists only within the browser test.

Run `pnpm readiness:check` to see unresolved production requirements; it is expected to exit nonzero at this stage.

Do not substitute real tenant data for the synthetic fixtures or deploy placeholder configurations. See [the build report](../BUILD-REPORT.md) for the remaining work.
