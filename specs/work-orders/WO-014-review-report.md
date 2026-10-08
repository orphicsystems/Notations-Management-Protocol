# WO-014: Review report builder (paid review deliverable)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-014 | v1, launch-critical | M1 | WO-010, WO-012, WO-013 | one session |

## Goal
Staff assemble the paid review report the client keeps: operations map, leak list (in order of impact) and 90-day plan, with frozen metric envelopes and presence findings as evidence. The report is copy-linted, approved by the Founder, then released into the client's portal for download. It is never emailed by the platform.

## Context and dependencies
- Read: `DATA-MODEL.md` §4.21; `ARCHITECTURE.md` §6.5.
- Business rule: the paid review is run like a site visit. The client keeps a report with three parts: an operations map (how work and leads flow today), a leak list (where leads, time and money are lost, in order of impact) and a 90-day plan (what to fix first, whether or not they hire us).

## Scope
**In:** `packages/reports` (section schemas, versioned templates, renderer to sanitised HTML and Markdown with print stylesheet), console editor, `review_report` subject handler for the approval gate, portal Reports page, usage meter `report_renders`.
**Out:** PDF generation service (use browser print in v1); monthly letters and digests (WO-018).

## Files and modules to create
- `packages/reports/src/{schema.ts,templates/review@1.ts,render.ts,sanitize.ts,subject.ts,index.ts}`
- `infra/migrations/tenant/0007_reports.sql`
- `workers/console/src/routes/reports.ts` (`GET/POST/PUT /staff/reports`, `POST /staff/reports/:id/submit`)
- `workers/api/src/routes/reports.ts` (`GET /api/reports`, `GET /api/reports/:id`, `GET /api/reports/:id/download?format=html|md`)
- `apps/console/src/pages/ReportEditor.tsx`, `apps/web/src/pages/Reports.tsx`
- `tests/reports/*.test.ts`

## Interfaces and types
```ts
export interface OperationsStep { order: number; stage: string; tool_category: string; owner: 'client' | 'client_team' | 'hushline'; handoff_to: string | null; leak_flag: boolean }
export interface LeakItem { rank: number; title: string; impact_area: 'leads' | 'time' | 'money'; explanation: string; evidence: { type: 'metric_value' | 'presence_finding' | 'observation'; id?: string; tag: EvidenceTag }[] }
export interface PlanItem { weeks: [number, number]; action: string; owner: 'client' | 'hushline'; depends_on: number[] }
export interface ReviewReportSections { summary: string; operations_map: OperationsStep[]; leak_list: LeakItem[]; plan_90_day: PlanItem[]; metric_snapshot: MetricEnvelope[]; presence_summary: { audit_id: string; findings: { check_key: string; severity: string }[] } | null; data_notes: string }
export function renderReport(r: ReviewReportSections, template: 'review@1', brand: Brand): { html: string; markdown: string };
```
Rules: plan weeks within 1-13; leak ranks contiguous from 1; every leak item has at least one evidence entry; `observation` evidence is tagged `UNVERIFIED` unless staff attach a metric or finding; metric snapshot envelopes are copied at submission time (frozen) with their `metric_value` IDs; no income, results or advice language (copy lint); footer text from the copy catalog stating the report describes what was observed and is not a promise of results.

## Steps
1. Schemas and validation.
2. Renderer: Markdown first, HTML via a sanitising renderer (no raw HTML from input; allowlisted tags only); print stylesheet.
3. Console editor (operator assigned, founder); autosave as draft; each save recomputes `content_sha256`.
4. Subject handler `review_report`: submit runs copy lint, creates the approval request; on approval, render and store HTML and Markdown in `t/<tenant>/reports/`, set `released`; edits after approval supersede.
5. Portal Reports page (viewer and owner) with downloads; meter `report_renders` per render.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/reports/schema.test.ts` › `leak ranks must be contiguous and every leak needs evidence`
- [ ] `tests/reports/schema.test.ts` › `plan weeks outside 1 to 13 are rejected`
- [ ] `tests/reports/render.test.ts` › `renderer strips scripts and raw HTML from input`
- [ ] `tests/reports/render.test.ts` › `metric snapshot is frozen at submission`
- [ ] `tests/reports/approval.test.ts` › `client cannot see a report before founder approval`
- [ ] `tests/reports/approval.test.ts` › `edit after approval supersedes the approval and hides the release`
- [ ] `tests/reports/copy.test.ts` › `report with an income promise cannot be submitted`
- [ ] `tests/reports/storage.test.ts` › `rendered files are stored encrypted under the tenant prefix`

## Security and privacy notes
- Reports hold business facts. No customer names or contact details; the editor warns on emails or phone numbers detected by `stripPii` and blocks submission.

## Definition of done
Global definition, plus: a synthetic sample report rendered to `docs/samples/review-report-sample.md` (synthetic business, no real names).

## Report to return
`PREAMBLE.md` §9, plus: the sample report path; template version.
