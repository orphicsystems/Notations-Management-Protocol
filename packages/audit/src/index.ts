import { canonical, newId, nowIso, sha256, assert } from '../../core/src/index';
import { auditStore, type Env, type TenantContext } from '../../tenant-db/src/index';
export interface AuditRow {
  id: string;
  chain_id: string;
  seq: number;
  actor_id: string;
  action: string;
  object_id: string | null;
  outcome: string;
  request_id: string;
  details_json: string;
  occurred_at: string;
  prev_hash: string;
  hash: string;
}
export function validateDetails(details: Record<string, string | number | boolean>) {
  const allowed = new Set([
    'content_hash',
    'reason_code',
    'count',
    'status',
    'version',
    'grade',
    'bytes',
  ]);
  assert(
    Object.keys(details).every((k) => allowed.has(k)),
    'AUDIT_DETAILS_REJECTED',
  );
  return details;
}
export async function recordAudit(
  env: Env,
  ctx: Pick<TenantContext, 'tenantId' | 'actor' | 'requestId'>,
  action: string,
  objectId: string | null = null,
  details: Record<string, string | number | boolean> = {},
  outcome = 'allowed',
) {
  validateDetails(details);
  const store = auditStore(env);
  // The unique(chain_id,seq) constraint prevents forks across isolates. Retry only
  // sequence conflicts, never swallow an audit-storage failure.
  for (let attempt = 0; attempt < 20; attempt++) {
    const head = await store.head(ctx.tenantId);
    const row = {
      id: newId('aud'),
      chain_id: ctx.tenantId,
      seq: (head?.seq ?? 0) + 1,
      actor_id: ctx.actor.user_id,
      action,
      object_id: objectId,
      outcome,
      request_id: ctx.requestId,
      details_json: canonical(details),
      occurred_at: nowIso(),
      prev_hash: head?.hash ?? '0'.repeat(64),
    };
    const hash = await sha256(canonical(row));
    try {
      await store.append([...Object.values(row), hash]);
      return;
    } catch (error) {
      if (!String(error).includes('UNIQUE')) throw error;
    }
  }
  throw new Error('AUDIT_CONTENTION');
}
export async function verifyChain(
  rows: AuditRow[],
): Promise<{ ok: boolean; firstBadSeq?: number }> {
  let hash = '0'.repeat(64),
    seq = 0;
  for (const row of rows) {
    const { hash: actual, ...data } = row;
    if (row.seq !== ++seq || row.prev_hash !== hash || (await sha256(canonical(data))) !== actual)
      return { ok: false, firstBadSeq: row.seq };
    hash = actual;
  }
  return { ok: true };
}
