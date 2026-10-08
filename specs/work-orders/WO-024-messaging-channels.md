# WO-024: Messaging channels behind the approval gate (v2)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-024 | **v2, not launch-critical. Do not start until the Chairman decides Q-2 (client channel) and approves sending at all.** | post-M3 | WO-012, WO-016 | one session per channel |

## Goal
Add channel adapters (for example WhatsApp Business for Notation Systems correspondence, Telegram for the commercial side, and business email) that plug into the Dispatcher only, so that sending is still impossible without a Founder approval bound to the exact content hash.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.5; `DATA-MODEL.md` §4.11, §4.12; `PREAMBLE.md` §5.1.

## Scope
**In:** one `ChannelAdapter` per approved channel inside `packages/approvals/src/adapters/`; Dispatcher change from `released_manual` to `sent` for adapter channels; provider credentials as Workers secrets; egress allowlist entries per provider; delivery status recording (status only, no body); per-channel rules below; readiness check update.
**Out:** inbound message processing into tenant data; bulk or campaign sending; cold first messages.

## Per-channel rules (all enforced in code and tested)
- No cold first contact: a draft to a recipient without a recorded prior relationship or opt-in is refused.
- Commercial messages carry sender identification and an unsubscribe mechanism (anti-spam rules such as CASL); missing fields block approval.
- Telegram: never carries a client's end-customer data; drafts whose recipient or content is classed `client_customer_pi` are refused for Telegram.
- Every send re-checks the approval in the Dispatcher; standing permissions apply only if the Chairman has enabled the flag and created one.
- New providers are subprocessors: the DPA subprocessor list must be updated before enabling (readiness check `manual`).

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/channels/<channel>.test.ts` › `adapter sends only through the dispatcher with a valid founder approval`
- [ ] `tests/channels/<channel>.test.ts` › `post-approval edit blocks the send`
- [ ] `tests/channels/rules.test.ts` › `cold first message is refused`
- [ ] `tests/channels/rules.test.ts` › `commercial message without identification or unsubscribe cannot be approved`
- [ ] `tests/channels/rules.test.ts` › `telegram refuses end-customer data`
- [ ] `tests/channels/logging.test.ts` › `message bodies never appear in logs or audit`

## Definition of done
Global definition, plus: ADR amending ADR-0014.

## Report to return
`PREAMBLE.md` §9, plus: provider endpoints added to the egress allowlist; secrets required (names only).
