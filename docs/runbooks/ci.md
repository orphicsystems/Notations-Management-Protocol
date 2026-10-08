# Verification

The Verify workflow installs the frozen lockfile and runs `pnpm verify`, then Chromium browser tests. A separate job installs a versioned Gitleaks CLI using the Go module checksum database and scans full Git history with redaction.

A failed guardrail should be fixed in source. Do not skip the check. The license checker traverses runtime and development dependency graphs, distinguishes runtime from tool-only allowances, and rejects unknown licenses. Unused optional native image packages are excluded at installation.

The readiness check is separate: it must fail while the production checklist is incomplete. There is intentionally no deploy workflow in this development build.
