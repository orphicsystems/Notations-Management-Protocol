# WO-031: Market Brief MCP

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-031 | MCP phase | M4a (built first) | WO-022, WO-026, WO-027, WO-028, WO-029, WO-030 | one session |

## Goal
Serve Founder-released Market Brief versions to licensed tenants over `workers/mcp-brief`, a worker with no tenant bindings. Inputs are enum selectors only, outputs are precomputed released cells with the label, and the WO-022 brief minimums apply. The pooling thresholds stay dormant and guarded until WO-023.

## Context and dependencies
- Read: `MCP.md` §2, §6.1, §8, §9; `ARCHITECTURE.md` §6.4; `DATA-MODEL.md` §4.22; WO-022 (label, minimums, released versions, no excerpts).
- Counsel ruling 1: this product is built first. Ruling 5: brief minimums and pooling thresholds stay distinct.

## Scope
**In:**
- A brief tool registry in `packages/tools/src/brief/`:
  - Tools: `listLicensedNiches`, `getLatestBrief`, `getBriefVersion`, `getBriefSection`.
  - `invokeBriefTool(briefCtx, name, input, opts)`, which mirrors the WO-019 pipeline: parse, enum check, limit, resolve the niche and version inside licence and releases, project, label, audit, meter.
  - `EntityKind` additions `niche` and `brief_release`.
- Wiring into `workers/mcp-brief`.
- Reads only released versions from brief D1 (read-only) via `briefStore`.
- `BRIEF_LABEL`, release version, source mix and brief schema version required in the output schema.
- Threshold guards:
  - every trend shown meets ≥ 3 items from ≥ 2 independent origins (re-checked at serve time);
  - any cell flagged `derived_from_tenant_data` is refused unless the aggregate flag from WO-023 is on, and then must meet Q-14 thresholds.

**Out:** filters, drill-down, free-text search, excerpts, standalone licensees (Q-46), pooled cells (WO-023), translation.

## Files and modules to create
- `packages/tools/src/brief/{registry.ts,invoke.ts,tools/listLicensedNiches.ts,tools/getLatestBrief.ts,tools/getBriefVersion.ts,tools/getBriefSection.ts}`
- `packages/brief/src/serve-guards.ts`
- `workers/mcp-brief/src/index.ts` (edit)
- `tests/mcp/brief/{tools.test.ts,thresholds.test.ts,licence.test.ts,no-tenant.test.ts,golden.test.ts}`

## Interfaces and types
```ts
export type BriefSectionKey = 'main' | 'low_confidence' | 'source_mix' | 'method';
export interface BriefReleaseView {
  niche_id: string; version: string; period: string; released_at: string;
  label: typeof BRIEF_LABEL;                         // required
  brief_schema_version: string;                      // required
  source_mix: { outlet_type: string; count: number }[];  // required
  trends: TrendView[]; low_confidence: TrendView[];
}
export interface TrendView {
  topic_id: string; signal: 'discourse';             // never 'capability'
  item_count: number; origin_count: number;          // public items and origins, ≥ 3 and ≥ 2
  evidence: EvidenceTag[]; outlets: UntrustedText[];  // outlet names are public_source untrusted text
}
export interface BriefContext { grantId: Id<'mgr'>; tenantId: Id<'ten'>; licensedNiches: string[] } // tenantId used only for licence and metering; no tenant store
```

## Steps
1. Write the brief registry and pipeline, and generate the MCP descriptors through `toMcpTool`.
2. Build the release reader (released status only) and project through `BriefReleaseView` / `BriefSectionView`.
3. Add serve-time guards for minimums and the dormant pooled-cell guard.
4. Golden files per tool on a synthetic released brief; add a catalogue-lock entry.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/brief/no-tenant.test.ts` › `mcp-brief has no tenant bindings and briefStore is read-only`
- [ ] `tests/mcp/brief/tools.test.ts` › `brief tools reject filter, topic, region and free-text arguments`
- [ ] `tests/mcp/brief/tools.test.ts` › `only released versions are served; draft or awaiting_founder versions return UNKNOWN_ID`
- [ ] `tests/mcp/brief/tools.test.ts` › `every brief result includes label, source mix, version and schema version`
- [ ] `tests/mcp/brief/tools.test.ts` › `signal is always discourse`
- [ ] `tests/mcp/brief/tools.test.ts` › `excerpt fixtures never appear in brief output`
- [ ] `tests/mcp/brief/thresholds.test.ts` › `trend with fewer than 3 items or 2 origins is withheld`
- [ ] `tests/mcp/brief/thresholds.test.ts` › `cell derived from tenant data is refused while aggregates are off`
- [ ] `tests/mcp/brief/thresholds.test.ts` › `brief minimums and pooling thresholds are separate configs`
- [ ] `tests/mcp/brief/licence.test.ts` › `unlicensed niche returns UNKNOWN_ID`
- [ ] `tests/mcp/brief/licence.test.ts` › `command tenant cannot read a niche without a released brief`
- [ ] `tests/mcp/brief/golden.test.ts` › `golden responses match for every brief tool`

## Security and privacy notes
- No tenant data can be reached: there are no bindings for it. The tenant ID in the context only keys the licence and usage rows in control.
- Outlet names are public but still untrusted text. No source URLs are returned in v1.

## Definition of done
Global definition, plus: `docs/mcp.md` documents the brief tools with one synthetic example each.

## Report to return
`PREAMBLE.md` §9, plus: brief tool list with versions; threshold configs and where each is read.
