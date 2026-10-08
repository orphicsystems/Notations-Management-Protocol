# WO-018: Decision queue with five-level grading, plus digest and letter drafts

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-018 | v1, launch-critical | M2 | WO-010, WO-011, WO-012 | one session (split after step 5: queue, then digest and letter) |

## Goal
One queue of what needs the client's decision. Items enter only when a metric crosses both a value threshold and a change-versus-baseline threshold on enough data. Grades are deterministic, stored with their inputs, replayable and explained. The client acts on any item in their own business with no Founder step; the Founder is notified of every grade-5 item; anything the platform would send or execute becomes a draft for approval. Operator-tier and above tenants also get weekly digest and monthly letter drafts.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.3, §6.5; `DATA-MODEL.md` §2 (`DecisionGrade`), §4.10, §4.11; `PREAMBLE.md` §5.2.

## Scope
**In:** `packages/decisions` (admission, grading rules `grades@1`, recomputation, visibility cap, explanations, client actions, Founder notification, digest and letter builders); tenant migration for `decision_item` (append-only triggers) and `decision_action`; API and portal queue panel and item page; console queue view; weekly and monthly draft generation jobs (capability `digest_and_letter_drafts`); ADR-0015.
**Out:** tuning against outcomes (v2); Market Brief items in the queue (WO-022 adds them capped at grade 3).

## Files and modules to create
- `packages/decisions/src/{admission.ts,grading.ts,rules/grades@1.ts,recompute.ts,visibility.ts,explain.ts,actions.ts,notify.ts,digest.ts,letter.ts,index.ts}`
- `packages/decisions/templates/{digest@1.ts,letter@1.ts}` (copy keys only)
- `infra/migrations/tenant/0008_decisions.sql`
- `workers/jobs/src/handlers/{decisionsEvaluate.ts,digestDraft.ts,letterDraft.ts}`
- `workers/api/src/routes/decisions.ts` (`GET /api/decisions`, `GET /api/decisions/:decisionId`, `POST /api/decisions/:decisionId/actions`, `POST /api/decisions/:decisionId/draft`)
- `apps/web/src/components/DecisionQueue.tsx`, `apps/web/src/pages/DecisionItem.tsx`; console `apps/console/src/pages/TenantQueue.tsx`
- `tests/decisions/*.test.ts`, `packages/test-utils/src/fixtures/grading-matrix.json`
- `docs/adr/0015-decision-grades.md`, `docs/decision-queue.md`

## Interfaces and types
```ts
export interface GradeInputs {
  metricId: string; metricVersion: number; statuses: QualityStatus[]; // every input's status
  n: number; minN: number; minCountFloor: number;                     // floor default 3 (ASSUMED)
  value: number | null; valueMin: number; changeVsBaseline: number | null; changeThreshold: number;
  deadlineBusinessDays: number | null; sourceOfRecord: boolean; independentOrigins: number;
  personLevelContent: boolean; isBriefItem: boolean; onDashboard: boolean; hasOpenItem: boolean;
}
export interface GradeResult { admit: boolean; grade: DecisionGrade | null; needsSourceConfirmation: boolean; ruleVersion: 'grades@1'; reasons: string[] }
export function grade(i: GradeInputs): GradeResult; // pure, deterministic, never uses a model
```
`grades@1` (evaluate in order; first match wins):
1. `SCHEMA_FAIL` or `NO_DATA` in statuses, or `personLevelContent`, or `n < minCountFloor` → grade **1 ignore** (console only). Admitted only if `onDashboard` or `hasOpenItem`.
2. Any `STALE`, `INCOMPLETE` or `SOURCE_CONFLICT` → grade **2 hold**: shown as a data-fix task; decision withheld. Admitted only if `onDashboard` or `hasOpenItem`.
3. All inputs `OK`: admit only if `|value| ≥ valueMin` **and** `|changeVsBaseline| ≥ changeThreshold`; otherwise no item (an open item expires).
4. `n < minN` → grade **3 watch** (collapsed). Market Brief items never exceed 3.
5. (`sourceOfRecord` or `independentOrigins ≥ 2`) and (`deadlineBusinessDays ≤ 2` or `|changeVsBaseline| ≥ 2 × changeThreshold`) → grade **5 act now**.
6. Otherwise → grade **4 act this week**; if only one origin and it is not the source of record, cap at 4 and set `needsSourceConfirmation`.
Visibility: at most 5 items at grades 4-5 shown (configurable), ordered by grade, then deadline, then |change|; grade 3 collapsed; grade 2 shown as data-fix tasks; grade 1 console only.

Actions: `client_owner` may mark `acted`, `dismissed`, add `note`, or `source_confirmed` on any grade with no approval (a flagged grade-4 item needs `source_confirmed` before `acted`). Operators may act on behalf (recorded and visible to the client). `client_viewer` read-only. `POST .../draft` creates an `outbound_draft` linked to the item (approval gate applies). Every new grade-5 version notifies staff (`grade5_item`) and sets `founder_notified_at`.

Explanation (Law 25 automated-decision notice): every item page shows "How this was graded": the rule version, each input and which rule matched, plus a line that a person reviews on request (copy key). Raw inputs are stored in `inputs_json` for replay.

Digest (weekly, Monday in tenant timezone) and letter (monthly, first business day): built from metric envelopes (withheld values stay withheld with reasons), money number first; sections "What happened", "What's next", "Needs your decision" (grades 4-5); stored as `outbound_draft` (`channel` from tenant setting, default `portal_message`), status `draft`, for staff review and Founder approval.

## Steps
1. Migration with append-only triggers; regrade inserts a new version row; old versions retained.
2. Pure grading function plus the fixture matrix (at least 30 cases covering every rule and boundary).
3. Evaluate job after each quality gate run; recompute when inputs change; expire items that no longer qualify.
4. API, portal panel, item page with explanation; console view.
5. Actions and notifications; audit `decision.graded`, `decision.acted`, `decision.notified_founder`.
6. Digest and letter builders, jobs, copy lint, draft creation.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/decisions/grading.test.ts` › `fixture matrix yields expected grades`
- [ ] `tests/decisions/grading.test.ts` › `STALE input forces grade 2`
- [ ] `tests/decisions/grading.test.ts` › `brief items never exceed grade 3`
- [ ] `tests/decisions/grading.test.ts` › `item below either threshold is not admitted`
- [ ] `tests/decisions/grading.test.ts` › `single non-authoritative origin caps at 4 and flags source confirmation`
- [ ] `tests/decisions/replay.test.ts` › `replaying stored inputs reproduces the grade`
- [ ] `tests/decisions/schema.test.ts` › `grade outside 1 to 5 is rejected by the database`
- [ ] `tests/decisions/schema.test.ts` › `decision_item rejects UPDATE and DELETE`
- [ ] `tests/decisions/visibility.test.ts` › `at most 5 items at grades 4 and 5 are visible`
- [ ] `tests/decisions/actions.test.ts` › `client owner can act on a grade 5 item with no founder step`
- [ ] `tests/decisions/actions.test.ts` › `viewer cannot act`
- [ ] `tests/decisions/actions.test.ts` › `flagged grade 4 item needs source confirmation before acted`
- [ ] `tests/decisions/notify.test.ts` › `every grade 5 version notifies the founder exactly once`
- [ ] `tests/decisions/draft.test.ts` › `drafting from an item creates an outbound draft that needs founder approval`
- [ ] `tests/decisions/digest.test.ts` › `digest puts the money number first and keeps withheld values withheld`
- [ ] `tests/decisions/digest.test.ts` › `digest and letter drafts are generated only for tenants with the capability`
- [ ] `tests/copy/decisions.test.ts` › `all decision, digest and letter copy passes copy lint`

## Security and privacy notes
- Grades never come from a model. Items never contain customer-level content (`personLevelContent` forces grade 1).

## Definition of done
Global definition, plus: `docs/decision-queue.md` explains the five levels in plain English for clients.

## Report to return
`PREAMBLE.md` §9, plus: the fixture matrix summary (rule → number of cases).
