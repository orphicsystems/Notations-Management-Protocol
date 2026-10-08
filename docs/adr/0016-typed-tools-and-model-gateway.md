# ADR-0016: Typed tools and a closed model gateway

Status: implemented for internal HTTP and console access; production verification pending.

Tools live in a fixed registry with strict Zod input/output schemas, fixed vocabulary and declared tenant-scoped ID parameters. The tenant comes from the existing session context. No tool handler accepts a caller-selected tenant, arbitrary query, SQL or URL.

Portal and tool metric reads share one service, so a tool cannot silently compute a different money number. Canonical metric definitions and recorded decision versions are attached before results are annotated. Unknown or cross-tenant IDs return the same error.

The only write tool creates an unapproved draft via the existing approval package. It never submits, approves, releases or sends. Every invocation records an input hash and outcome; successful draft calls consume credits. Untrusted source text remains data. The model gateway has no provider transport and always raises MODEL_DISABLED.

The supplied v2 package adds an MCP phase after M3. Internal tool construction is a prerequisite, not evidence that M3 or MCP launch gates are complete. HTTP and console are the only active channels in this build. External grant contexts, consent gates, output views and protocol adapters remain separate work.
