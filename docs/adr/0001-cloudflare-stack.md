# ADR-0001: Cloudflare stack

Status: implemented in the development foundation; production not qualified.

## Context

The supplied architecture specifies Workers, D1, R2, Queues, and Durable Objects.

## Decision

Use TypeScript, Hono, React, Vite, and the requested Cloudflare runtime. Keep all resource IDs as provisioning placeholders. Keep hosted models and sending adapters disabled.

## Consequences

Runtime health tests execute in workerd. Local SQLite tests validate SQL semantics, and do not on their own qualify live Cloudflare infrastructure. Provisioning and operational workflows require further implementation and review before production use.

## Alternatives

A different cloud or a shared tenant table was not selected.
