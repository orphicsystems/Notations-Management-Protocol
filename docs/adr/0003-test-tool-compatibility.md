# ADR-0003: Compiler API and Worker test compatibility

Status: accepted development-tool choice.

## Context

The stable TypeScript 7 compiler does not provide the API required by typescript-eslint. Cloudflare's specified vitest-pool-workers package currently supports Vitest 4.1 and has been renamed upstream.

## Decision

Use TypeScript 7 for compilation and Microsoft's TypeScript 6 compatibility package for the ESLint API. Retain the requested Worker pool with its supported Vitest version and runtime compatibility date. Production worker configs retain their own compatibility date.

## Sources

- [Microsoft migration guidance](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0)
- [Cloudflare Worker testing](https://developers.cloudflare.com/workers/testing/vitest-integration/)

## Consequences

The lockfile freezes both compiler versions. A migration to the renamed test plugin is a separate tooling update.
