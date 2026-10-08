# WO-005: Audit log and incident register

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-005 | v1, launch-critical | M0 | WO-003, WO-004 | one session |

## Goal
Replace the in-memory `AuditSink` with a hash-chained, append-only audit log in the separate audit D1, serialised per chain by the `AuditChain` Durable Object, with daily anchors in R2 and a verifier. Add the incident register with automatic openings.

## Context and dependencies
- Read: `DATA-MODEL.md` §4.13, §4.14, §5; `ARCHITECTURE.md` §11, §14.

## Scope
**In:** `packages/audit` (action vocabulary, per-action details allowlist schemas, canonical JSON, hashing, verifier), `AuditChain` Durable Object in `workers/jobs`, `auditStore` writes via the DO, daily anchor cron, `GET /staff/audit` and `GET /api/audit` (own tenant, client_owner only) read endpoints with pagination, `data.read` events for tenant data reads, incident register service and automatic openings (tenant assertion failure, canary hit, prohibited ingest hook, secret residue hook), ADR-0008.
**Out:** console UI for audit and incidents (WO-021; return JSON now); external anchoring (v2).

## Files and modules to create
- `packages/audit/src/actions.ts`, `details.ts`, `canonical.ts`, `chain.ts`, `verify.ts`, `incidents.ts`, `sink.ts`, `index.ts`
- `workers/jobs/src/do/AuditChain.ts`
- `workers/jobs/src/cron/auditAnchor.ts`
- `workers/console/src/routes/audit.ts`, `workers/console/src/routes/incidents.ts`, `workers/api/src/routes/audit.ts`
- `infra/migrations/control/0003_incidents.sql` (if not in 0001)
- `tests/audit/*.test.ts`
- `docs/adr/0008-audit-chain.md`, `docs/runbooks/incident.md`

## Interfaces and types
```ts
export interface AuditInput {
  action: AuditAction; actor: { type: 'client' | 'staff' | 'system' | 'job' | 'agent_tool'; id?: string; role?: Role };
  tenantId?: Id<'ten'>; object?: { type: string; id: string }; dataClass?: DataClass;
  outcome: 'allowed' | 'refused' | 'error'; reasonCode?: string; requestId?: string; details?: Record<string, string | number | boolean>;
}
export function verifyChain(rows: AuditRow[]): { ok: true } | { ok: false; firstBadSeq: number };
export interface IncidentService {
  open(i: { category: IncidentCategory; tenantId?: Id<'ten'>; description: string; openedBy: 'system' | 'staff' }): Promise<Id<'inc'>>; // description passes PII detector or throws
  assess(id: Id<'inc'>, a: 'no_real_risk' | 'real_risk', by: Id<'usr'>): Promise<void>;
  recordNotification(id: Id<'inc'>, who: 'client' | 'regulator' | 'individuals', at: string): Promise<void>;
  close(id: Id<'inc'>, by: Id<'usr'>): Promise<void>;
}
```
`details` keys are validated per action against `details.ts`; any key containing `body`, `token`, `secret`, `email`, `phone`, `name`, `prompt`, `payload` is rejected.

## Steps
1. Canonical JSON (sorted keys, no whitespace) and SHA-256 chain.
2. `AuditChain` DO: holds head `(seq, hash)`, appends rows to audit D1 through `auditStore`, retries on UNIQUE conflict.
3. Replace `memorySinks().audit` in workers with the real sink; keep the memory sink for unit tests.
4. Add `data.read` events in the tenant-db read path for client and staff reads (object type and count only).
5. Daily anchor cron writes `{ chain_id, seq, hash, at }` per chain to the anchor bucket.
6. Verifier endpoint `GET /staff/audit/verify?chain=<tenant|platform>` for Founder and admin.
7. Incident service with PII detector (emails, phone numbers, long digit runs, names from a synthetic test list) and automatic openings wired into `tenant-db` assertion failures.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/audit/chain.test.ts` › `appended events form a valid chain`
- [ ] `tests/audit/chain.test.ts` › `editing any audit row fails chain verification`
- [ ] `tests/audit/chain.test.ts` › `UPDATE and DELETE on audit_event are rejected by triggers`
- [ ] `tests/audit/chain.test.ts` › `concurrent appends to one chain never fork`
- [ ] `tests/audit/details.test.ts` › `details with body, token, email or prompt keys are rejected`
- [ ] `tests/audit/anchor.test.ts` › `daily anchor writes chain heads to the anchor bucket`
- [ ] `tests/audit/read.test.ts` › `client_owner reads only own tenant audit; viewer gets 403`
- [ ] `tests/audit/read.test.ts` › `staff tenant data reads produce data.read events`
- [ ] `tests/audit/incidents.test.ts` › `tenant assertion failure opens a cross_tenant_hit incident`
- [ ] `tests/audit/incidents.test.ts` › `incident description containing an email address is rejected`
- [ ] `tests/audit/incidents.test.ts` › `incident retention_until is at least 24 months after closure`

## Security and privacy notes
- Audit and incidents are metadata only. No content, no personal data, no tokens.
- The audit D1 binding is held only by `tenant-db` and the `AuditChain` DO.

## Definition of done
Global definition, plus: every audit action used so far (auth, tenant switch, tenant_mismatch, data.read) is in the vocabulary with a details schema.

## Report to return
`PREAMBLE.md` §9, plus: the action vocabulary list; anchor file format; verifier performance on 10,000 synthetic events.
