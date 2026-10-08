# MCP phase status

The v2 archive is imported under specs: 46 Markdown documents, including MCP.md and WO-025 through WO-038. The earlier specification remains in Git history.

The revised product design calls for Market Brief MCP first, on a worker with no tenant storage bindings, followed by a separate gated Client MCP service. The existing application has not yet met the M3 prerequisites. No MCP endpoint, OAuth server or assistant connection is enabled by this change.

Implemented prerequisites:

- A ten-tool internal registry with strict schemas, vocabulary and tenant-scoped resolution.
- Shared durable rate limiting, channel metadata and hashed invocation logs.
- The getMetricDefinition tool.
- MCP meter/scope/consent/approval enums.
- Global flags defaulting off and a separate tenant flag table; missing tenant rows mean off.
- Versioned tier policy data with mcp_brief and mcp_client capabilities. Capabilities do not authorize data disclosure or activate endpoints.
- The model gateway stays off.

Still required: finish and verify M0–M3; OAuth grant and token lifecycle; isolated MCP workers and generated bindings; protocol/catalogue lock; output minimization and response caps; grant-specific metering and alerts; live consent/membership/capability revalidation; client setup and red-team suites. The v2 backlog remains distinct from the revised archive's version number.

Client MCP also requires the recorded ruling, assessment, accepted disclosure and written opt-in specified in MCP.md. This build records none of those as approved. The source legal assumptions remain unresolved; no legal conclusion is inferred from implementing enums or flags.

The archive's session-by-session operating instructions remain document content. No external messages, deployment, real tenant onboarding or outside-AI connection was performed.
