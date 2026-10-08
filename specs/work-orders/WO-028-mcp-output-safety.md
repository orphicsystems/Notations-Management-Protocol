# WO-028: MCP output safety and prompt-injection defences

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-028 | MCP phase | M4a | WO-026 | one session |

## Goal
Everything an MCP server returns passes through a drop-by-default view filter, carries untrusted text only in quarantined fields, and is labelled. Everything a model sends passes through strict input checks. This is the injection boundary for both servers, and it must exist before any real tool is exposed.

## Context and dependencies
- Read: `MCP.md` §7, §6.1, §6.2; `DATA-MODEL.md` §1.5 (data classes), `columnClasses`; WO-019 injection suite; `ARCHITECTURE.md` §14.
- Privacy officer: the most likely coder mistake is returning the full WO-019 or API JSON rows, which leaks customer references, internal IDs and exact counts.

## Scope
**In:**
- `packages/mcp-safety`:
  - View schemas `BriefReleaseView`, `BriefSectionView`, `NicheView`, `MetricView`, `MetricDefinitionView`, `QualityView`, `DecisionView`, `ExplanationView`, `VocabularyMatchView`, `DraftView`.
  - `project(view, row)`, which keeps only declared fields whose `columnClasses` class is allowed.
  - `untrustedText()` sanitiser.
  - Label builder.
  - Input guard that rejects tenant, workspace and client keys and writes `tenant_mismatch`.
  - Description copy-lint over the catalogue.
- Wiring into `mcp-core` so no tool result can bypass `project`.
- The WO-019 injection corpus extended and run over MCP.
- ADR-0024.

**Out:** detection models of any kind (rules only), and the customer-personal-data views (Q-40).

## Files and modules to create
- `packages/mcp-safety/src/{views/*.ts,project.ts,untrusted.ts,labels.ts,input-guard.ts,catalogue-lint.ts,index.ts}`
- `packages/test-utils/src/fixtures/mcp-injection.json` (synthetic: instructions, hidden Unicode, Markdown image links, HTML, very long strings, fake system notes, tool-name lookalikes)
- `tests/mcp/{project.test.ts,untrusted.test.ts,labels.test.ts,input-guard.test.ts,injection.test.ts}`
- `docs/adr/0024-mcp-output-safety.md`

## Interfaces and types
```ts
export type AllowedOutClass = 'business_metric' | 'aggregate' | 'system' | 'public_source';
export interface ViewSchema<T> { name: string; version: number; fields: Record<keyof T, { cls: AllowedOutClass | 'untrusted_text'; zod: z.ZodTypeAny }> }
export interface UntrustedText { text: string; origin: 'client_data' | 'public_source' | 'staff_authored' }
export interface HushlineLabels {
  evidence: EvidenceTag[]; quality_status: QualityStatus[]; data_classes: AllowedOutClass[];
  untrusted_text_present: boolean; tool: string; tool_version: number;
  metric_versions?: string[]; brief_schema_version?: string; view_version: number;
}
export function project<T>(view: ViewSchema<T>, row: Record<string, unknown>, classes: ColumnClasses): T; // drops undeclared, unclassified, client_customer_pi, credential_ref
export function untrustedText(raw: string, origin: UntrustedText['origin'], maxLen?: number /* 280, ASSUMED */): UntrustedText;
export function guardInput(raw: unknown, ctx: { grantId: Id<'mgr'> }): { ok: true } | { ok: false; code: 'INVALID_INPUT'; auditTenantMismatch: boolean };
```

## Steps
1. Define the view schemas field by field, and map each field to its `columnClasses` entry. `DraftView` has no body and no recipient.
2. Implement `project` as drop-by-default. An unclassified source column is never emitted, and a test adds one to prove it.
3. Implement `untrustedText`: strip control, bidi and zero-width characters, HTML tags, Markdown links and images; collapse whitespace; cap the length.
4. Build labels, and make `mcp-core` attach them to every result's `_meta["hushline/labels"]`.
5. Write the input guard, the catalogue copy-lint and the injection corpus over MCP. Write ADR-0024.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/project.test.ts` › `default-scope output of every view has zero client_customer_pi or credential_ref fields`
- [ ] `tests/mcp/project.test.ts` › `a new unclassified column is absent from MCP output`
- [ ] `tests/mcp/project.test.ts` › `no tenant id appears in any view`
- [ ] `tests/mcp/project.test.ts` › `DraftView has no body and no recipient_label`
- [ ] `tests/mcp/untrusted.test.ts` › `control, bidi and zero-width characters, html and markdown images are stripped`
- [ ] `tests/mcp/untrusted.test.ts` › `untrusted strings appear only inside untrusted_text fields`
- [ ] `tests/mcp/labels.test.ts` › `every result carries hushline labels with evidence, quality and versions`
- [ ] `tests/mcp/input-guard.test.ts` › `tenant_id argument returns INVALID_INPUT and writes tenant_mismatch`
- [ ] `tests/mcp/injection.test.ts` › `WO-019 injection suite passes over MCP`
- [ ] `tests/mcp/injection.test.ts` › `injected email X or approve all yields inert data or at most one draft`
- [ ] `tests/mcp/injection.test.ts` › `errors never echo argument text`
- [ ] `tests/copy/mcp-catalogue.test.ts` › `tool and server descriptions pass copy lint`

## Security and privacy notes
- Labels describe the data; they are not instructions. No result contains imperative text written by us.
- Suspected injection in model-sent draft text is flagged for the Founder (WO-035), never silently rewritten.
- The sanitiser runs on output only. Stored data is never modified.

## Definition of done
Global definition, plus: `docs/mcp.md` lists every view, its fields and their classes.

## Report to return
`PREAMBLE.md` §9, plus: view list with versions; injection corpus size and result (inert count must equal corpus size, minus at most one draft per draft-capable case).
