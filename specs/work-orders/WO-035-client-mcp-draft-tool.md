# WO-035: Client MCP draft-only write through the approval gate

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-035 | MCP phase | M4b | WO-034, WO-012 | half session |

## Goal
Expose exactly one write over Client MCP, `createOutboundDraft`, under the opt-in `client:draft` scope. It creates a WO-012 draft attributed to the assistant connection, runs copy lint and PII checks, flags suspected injection to the Founder, and can never approve, release or send.

## Context and dependencies
- Read: `MCP.md` §5.3, §6.2, §7.6, §7.7; `ARCHITECTURE.md` §6.5; WO-012, WO-019 (`createOutboundDraft`), WO-028 (`DraftView`).

## Scope
**In:**
- Expose `createOutboundDraft` with `client:draft`.
- `created_by_kind='mcp_client'`, with `created_by` the grant's user and the grant ID recorded on the draft's audit event.
- Copy lint; PII check on body and subject.
- Rule-based injection flag (`lint_result_json.injection_suspected`) shown to the Founder in the approval view, together with the source "assistant connection <client app label>".
- Draft cap per tenant per hour (WO-029).
- Return only `DraftView`.

**Out:** editing, cancelling or listing drafts over MCP; any approval, release or send path; standing permissions; recipient lookup.

## Files and modules to create
- `workers/mcp/src/catalogue.ts` (edit), `packages/approvals/src/injection-flag.ts`
- `apps/console/src/components/DraftSourceBadge.tsx`
- `tests/mcp/client/{draft.test.ts,draft-injection.test.ts}`

## Interfaces and types
```ts
export interface DraftView { drf_id: Id<'drf'>; status: 'draft'; channel: OutboundChannel; content_sha256: string }
export interface InjectionFlag { suspected: boolean; rules_matched: string[] } // e.g. 'imperative_to_system', 'credential_request', 'link_to_unknown_host'
```
Allowed draft fields over MCP: `channel` (enum), `subject`, `body`, `decision_id` (optional; resolved in tenant), `recipient_label` (accepted as input, stored as `client_customer_pi`, never returned).

## Steps
1. Register the tool for `client:draft` grants only, and regenerate the lock.
2. Attribution, lint, PII check and the injection flag. A failed lint returns `INVALID_INPUT` with rule codes only.
3. Console badge and approval-view flag.
4. Tests for scope, outcomes and no egress.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/mcp/client/draft.test.ts` › `createOutboundDraft via MCP produces exactly one draft awaiting the founder`
- [ ] `tests/mcp/client/draft.test.ts` › `draft creation makes zero safeFetch calls`
- [ ] `tests/mcp/client/draft.test.ts` › `client:read grant cannot list or call createOutboundDraft`
- [ ] `tests/mcp/client/draft.test.ts` › `MCP actors cannot approve, release or send`
- [ ] `tests/mcp/client/draft.test.ts` › `returned DraftView contains no body or recipient`
- [ ] `tests/mcp/client/draft.test.ts` › `draft records created_by_kind mcp_client and the grant in audit`
- [ ] `tests/mcp/client/draft-injection.test.ts` › `injected approve all or email X text yields one flagged draft and nothing else`
- [ ] `tests/mcp/client/draft-injection.test.ts` › `banned words in draft text are rejected with rule codes only`

## Security and privacy notes
- The Founder sees that the draft came from an assistant connection, and which one.
- The draft cap limits flooding the approval queue.

## Definition of done
Global definition, plus: approval view screenshot from local synthetic data attached to the report.

## Report to return
`PREAMBLE.md` §9, plus: list of injection rules and their test cases.
