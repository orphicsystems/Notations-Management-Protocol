# ADR-0021: Shared tool admission limits and channel metadata

Status: internal HTTP/console implementation verified locally; MCP integration deferred.

Every successfully parsed invocation enters the same limiter before entity resolution or handler execution. The counter key omits the channel, preventing a caller from gaining another allowance by switching between HTTP and console. A Durable Object namespace uses one hashed brand/tenant name and a transaction over the applicable actor/tenant windows. The counter store is accessed only through tenant-db.

A SQLite-backed Durable Object owns the counter state. Configuration templates place it in the jobs worker; local emulation co-locates the identical class with the API through a separate local entry point. This follows Cloudflare's [storage guidance](https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/) and [Durable Object testing approach](https://developers.cloudflare.com/durable-objects/examples/testing-with-durable-objects/).

ASSUMED fixed-window limits are in packages/schema/limits.json. A rejected admission changes no counters, runs no handler, meters zero and includes retry-after. Expired counters are removed by an alarm. Missing bindings refuse calls rather than falling back to an in-memory production limit.

Forward-only migrations add channel, actor type, request ID, safe outcome/error metadata and draft attribution. Historical actor types remain null when they were never recorded; they are not invented. Existing rows gain the HTTP channel default and otherwise retain their values. Invocation rows become append-only.

The Worker test configuration is isolated from development secrets and pins 2026-08-15, supported by the installed test runtime. Local Wrangler uses the application compatibility date 2026-10-08. Actual workerd RPC tests run 100 concurrent admissions and require exactly 60 successes, plus independent namespace checks.

Grant-specific counters and MCP actor authentication are not reachable yet. The reserved MCP channel is refused; all MCP flags remain off. This ADR records implemented shared prerequisites, not completion of WO-025 or any M4 launch gate.
