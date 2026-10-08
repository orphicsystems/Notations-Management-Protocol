# ADR-0002: Workspace layout

Status: accepted for implementation.

## Context

The source specification defines two apps, four workers, and shared packages.

## Decision

Keep that layout with strict TypeScript, a committed pnpm lockfile, centralized copy, and one verification command. Dependencies are pinned by the lockfile. Storage bindings are accessed through tenant-db. Client and staff workers share route construction with separate session-kind checks.

## Consequences

Shared logic is checked once and bundled separately for each deployment. Package markers explicitly identify components whose implementation remains pending; they are not feature implementations.

## Alternatives

Independent repositories would duplicate policy and type definitions.
