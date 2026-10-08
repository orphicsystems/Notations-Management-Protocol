# WO-038: Ontology MCP (later)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-038 | v2 (backlog) | after M4b | WO-026, WO-028; Counsel's ontology modules approved and moved into the repo (Q-47) | one session |

## Goal
Publish the public schema (no data) in two steps: versioned, hashed static JSON first, then a local stdio MCP server for lookups and stateless validation. A remote server is not in scope.

## Context and dependencies
- Read: `MCP.md` §6.3; `DATA-MODEL.md` §2 (vocabulary); WO-019 (vocabulary source of truth).
- Counsel's ontology work (core module at version 0.1.0 plus segment modules) is outside this repo. It differs from the specs in places (see Q-47). The coder does not import it until Counsel reconciles and copies it in.

## Scope
**In:**
- **Step 1:** `pnpm ontology:publish` writes `public/ontology/<module>@<version>.json` plus a SHA-256 manifest. Contents: classes, properties, lifecycle schemes, units and metric definition schemas, with no values, tenants or examples containing data.
- **Step 2:** `packages/ontology-mcp`, a stdio server using the official SDK. Tools: `lookupTerm`, `listClasses`, `getLifecycleScheme`, `validateExample`.
- Limits: 64 KB payload and depth caps; errors never echo input; nothing stored or logged beyond size and result.
- The platform never reads vocabulary back from published files at runtime; its vocabulary still comes from `packages/schema`.

**Out:** a remote ontology server, auth, metering, any tenant or brief data.

## Files and modules to create
- `infra/scripts/ontology-publish.ts`, `public/ontology/` (generated)
- `packages/ontology-mcp/src/{server.ts,tools/*.ts,limits.ts,index.ts}`
- `tests/ontology-mcp/{publish.test.ts,tools.test.ts,limits.test.ts}`
- `docs/adr/0026-ontology-publication.md`

## Interfaces and types
```ts
export interface OntologyManifest { module: string; version: string; sha256: string; generated_at: string }
export function validateExample(input: unknown): { valid: boolean; errors: { path: string; code: string }[] }; // codes only; never echoes values
```

## Steps
1. Publish script and manifest; hash check in CI.
2. Stdio server and tools; limits.
3. ADR-0026.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/ontology-mcp/publish.test.ts` › `published files contain no values, tenant ids or example data`
- [ ] `tests/ontology-mcp/publish.test.ts` › `manifest hashes match published files`
- [ ] `tests/ontology-mcp/limits.test.ts` › `payload over 64 KB is rejected`
- [ ] `tests/ontology-mcp/limits.test.ts` › `errors echo no input`
- [ ] `tests/ontology-mcp/tools.test.ts` › `server has no storage bindings and makes no network calls`

## Security and privacy notes
- The server is public by design, so it must carry nothing that is not already public.

## Definition of done
Global definition, plus: published module list in `docs/ontology.md`.

## Report to return
`PREAMBLE.md` §9, plus: published modules with versions and hashes.
