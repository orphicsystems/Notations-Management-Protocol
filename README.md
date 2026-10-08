# Hushline Management

A development implementation of the platform described in [the supplied specification](specs/README.md), with a responsive client portal and staff console.

**Not production-ready. The full specification is not yet implemented.** See the exact [implementation status and remaining work](docs/BUILD-REPORT.md). Use synthetic data only.

![Client portal preview](docs/screenshots/portal-desktop.png)

The revised specification is imported. This continuation adds ten authenticated typed tools, shared durable rate limiting, runtime tier policies and disabled MCP flags. See [the tool contract](docs/tools.md) and [MCP phase status](docs/mcp-status.md).

## Run the interfaces

Requires Node 24.14+ (24.x) and pnpm 11.25.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL and select **Explore a sample workspace**. The preview contains invented records; its actions stay in browser memory. It does not authenticate as a real user, persist client records, or send messages.

For the staff-console preview, run `pnpm dev:console` and open port 5174.

For the connected local portal with passkey login and persistent CSV imports, follow [the local development runbook](docs/runbooks/development.md).

## Verify

```sh
pnpm dev:secrets
pnpm verify
pnpm exec playwright install chromium
pnpm test:browser
```

The generated local keys are ignored by Git and never printed. Existing keys are preserved. Browser screenshots are saved to `docs/screenshots/`.

## Structure

- `apps/web`, `apps/console`: React/Vite interfaces.
- `workers/api`, `workers/console`: Hono API entry points.
- `workers/jobs`, `workers/brief`: reserved Worker entry points.
- `packages/`: storage boundaries and domain implementations.
- `infra/migrations/`: separate control, audit, tenant and brief schemas.
- `specs/`: original source specification, unchanged.
- `docs/BUILD-REPORT.md`: implemented behavior, verification limits and remaining work.

Cloud configuration contains placeholders. There are no cloud deploy credentials, real client records, external send adapters, or hosted model calls. `pnpm readiness:check` intentionally fails until the missing production requirements are completed.
