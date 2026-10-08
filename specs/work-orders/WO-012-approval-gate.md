# WO-012: Approval gate, outbound draft queue and Dispatcher (no sends in v1)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-012 | v1, launch-critical | M1 | WO-004, WO-005, WO-001 (copy-lint) | one session (split after step 4 if needed) |

## Goal
One server-side choke point for anything leaving the platform or executed on a client's behalf. Authors create drafts; only a Founder, with fresh step-up, approves a specific content hash; only the Dispatcher can release; v1 release means "a person sends it manually", and that is recorded. There are no channel adapters.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.5, §12.2, §14; `DATA-MODEL.md` §4.11, §4.12; `PREAMBLE.md` §5.1-§5.2.

## Scope
**In:** `packages/approvals` (drafts, approval requests, subject handler registry, Dispatcher logic, standing permission validation); `Dispatcher` Durable Object; tenant migration for `outbound_draft`; control approvals already exist (add columns if missing); client routes to create and view own drafts; staff routes for drafts, approvals inbox, decide, release, mark sent manually; `break_glass` and `connector_write_scope` subject handlers; staff notification `approval_pending`; minimal console pages (Approvals inbox, Draft view with lint findings, Approve/Reject with step-up, Release view with copy button, Mark sent); ADR-0014.
**Out:** any channel adapter (v2, WO-024); digest and letter templates (WO-018); full console polish (WO-021).

## Files and modules to create
- `packages/approvals/src/{drafts.ts,requests.ts,subjects.ts,dispatcher.ts,standing.ts,hash.ts,index.ts}`
- `workers/jobs/src/do/Dispatcher.ts`
- `infra/migrations/tenant/0005_outbound.sql` (with the CHECK constraint from `DATA-MODEL.md` §4.11)
- `workers/api/src/routes/drafts.ts` (`GET/POST /api/drafts`, `PUT /api/drafts/:id`, `POST /api/drafts/:id/submit`)
- `workers/console/src/routes/approvals.ts` (`GET /staff/approvals`, `GET /staff/approvals/:id`, `POST /staff/approvals/:id/decide`, `POST /staff/drafts/:id/release`, `POST /staff/drafts/:id/sent-manually`)
- `apps/console/src/pages/{Approvals,ApprovalDetail,Release}.tsx`
- `tests/outbound/*.test.ts`
- `docs/adr/0014-approval-gate.md`

## Interfaces and types
```ts
export function contentHash(d: { channel: OutboundChannel; recipient_label: string; subject: string | null; body: string; template_version_hash: string | null }): string; // sha256 of canonical JSON
export interface ApprovalSubjectHandler<K extends ApprovalKind = ApprovalKind> {
  kind: K;
  load(ctx: TenantContext | StaffContext, subjectId: string): Promise<{ contentHash: string; summarySafe: string }>;
  onApproved(ctx: StaffContext, subjectId: string, approvalId: Id<'apr'>): Promise<void>;
  onRejected(ctx: StaffContext, subjectId: string, approvalId: Id<'apr'>, reason: string): Promise<void>;
}
export function registerSubject(h: ApprovalSubjectHandler): void;
export interface DecideInput { approvalId: Id<'apr'>; decision: 'approved' | 'rejected'; reason?: string }
export function decide(ctx: StaffContext, input: DecideInput): Promise<void>; // requires founder role + step-up ≤ 300 s; re-loads subject and compares contentHash
export type DispatchRefusal = 'NO_APPROVAL' | 'NOT_FOUNDER' | 'STALE_STEP_UP' | 'HASH_MISMATCH' | 'APPROVAL_EXPIRED' | 'APPROVAL_SUPERSEDED' | 'ALREADY_RELEASED';
export interface ReleaseResult { status: 'released_manual'; releasedAt: string; text: { subject: string | null; body: string; recipient_label: string } }
export interface ChannelAdapter { channel: OutboundChannel; send(): never } // type exists; registry is EMPTY in v1
export const CHANNEL_ADAPTERS: ReadonlyMap<OutboundChannel, ChannelAdapter>; // must be empty; test asserts size 0
```
Rules:
- Drafts can be created by `client_owner` (own tenant), `operator` (assigned), `founder`, and the `agent_tool` actor (WO-019). Submitting runs copy lint; any finding blocks submission (`COPY_LINT_FAILED`).
- Approve or reject only by a user holding `founder`, step-up ≤ 5 minutes, through `decide()`. System, job and agent actors are refused.
- Any draft edit after submission or approval: new hash, status `draft`, approval `superseded`.
- Release only through the Dispatcher DO for that tenant: re-hash, check approval row (status, founder, step-up time recorded at approval, expiry), then set `released_manual`. Refusals are audited as `dispatcher.refused` with the reason.
- `sent_manually` records who and when; the body is never logged.
- Standing permissions: validation implemented; global flag `standing_permissions_enabled=false` means they never apply.

## Steps
1. Migration and draft service with hash recomputation on every edit.
2. Approval request service and subject registry (register `outbound_message`, `break_glass`, `connector_write_scope`).
3. Dispatcher DO and refusal reasons.
4. Routes with RBAC and step-up; audit events `draft.created`, `draft.submitted`, `approval.decided`, `dispatcher.released`, `dispatcher.refused`, `draft.sent_manually`.
5. Standing permission validator (template version hash, variable schema hash, recipient scope, daily cap, expiry).
6. Minimal console pages.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/outbound/dispatcher.test.ts` › `refuses release without approval and audits`
- [ ] `tests/outbound/dispatcher.test.ts` › `refuses approval decided by a non-founder`
- [ ] `tests/outbound/dispatcher.test.ts` › `refuses when step-up was older than 5 minutes at approval`
- [ ] `tests/outbound/dispatcher.test.ts` › `refuses after a post-approval edit`
- [ ] `tests/outbound/dispatcher.test.ts` › `refuses expired and superseded approvals`
- [ ] `tests/outbound/dispatcher.test.ts` › `direct API call to set status released_manual is rejected`
- [ ] `tests/outbound/drafts.test.ts` › `draft cannot leave awaiting_founder without founder approval`
- [ ] `tests/outbound/drafts.test.ts` › `copy lint finding blocks submission`
- [ ] `tests/outbound/drafts.test.ts` › `database CHECK rejects approved status without approval_id`
- [ ] `tests/outbound/adapters.test.ts` › `channel adapter registry is empty in v1`
- [ ] `tests/outbound/adapters.test.ts` › `no code path performs network sends` (mocked `safeFetch` records zero calls across the suite)
- [ ] `tests/outbound/standing.test.ts` › `standing permission rejects a new template version, out-of-scope recipient and cap plus one`
- [ ] `tests/outbound/standing.test.ts` › `standing permissions never apply while the global flag is off`
- [ ] `tests/outbound/audit.test.ts` › `audit events hold the content hash, never the body`

## Security and privacy notes
- Release shows the text once on screen for copying; it is never emailed or exported by the platform.
- `recipient_label` is personal data inside the tenant; never in control-plane `summary_safe`.

## Definition of done
Global definition, plus: ADR-0014 explains why v1 has no adapters and how v2 adapters plug into the Dispatcher only.

## Report to return
`PREAMBLE.md` §9, plus: state diagram of draft statuses as implemented; list of registered subject kinds.
