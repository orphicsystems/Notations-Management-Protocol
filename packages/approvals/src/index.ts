import { assert, canonical, newId, nowIso, sha256 } from '../../core/src/index';
import { policy, draftInput, type DraftInput } from '../../schema/src/index';
import { authorize, assertStepUp } from '../../auth/src/index';
import { assertCleanCopy } from '../../copy-lint/src/index';
import { recordAudit } from '../../audit/src/index';
import {
  controlStore,
  tenantStore,
  tsql,
  type TenantContext,
  type Env,
} from '../../tenant-db/src/index';
export const CHANNEL_ADAPTERS: ReadonlyMap<string, never> = new Map<string, never>();
export interface Draft extends DraftInput {
  id: string;
  tenant_id: string;
  content_sha256: string;
  status: string;
  approval_id: string | null;
}
export interface Approval {
  id: string;
  tenant_id: string;
  kind: string;
  subject_id: string;
  content_sha256: string;
  status: string;
  decided_role: string | null;
  decided_at: string | null;
  step_up_at: string | null;
  expires_at: string;
}
export function draftContent(d: DraftInput): DraftInput {
  return {
    channel: d.channel,
    recipient_label: d.recipient_label,
    subject: d.subject,
    body: d.body,
    template_version_hash: d.template_version_hash,
  };
}
export const contentHash = (d: DraftInput) => sha256(canonical(draftInput.parse(draftContent(d))));
async function loadDraft(ctx: TenantContext, id: string) {
  const d = (
    await tenantStore(ctx).sql<Draft>(
      tsql`SELECT * FROM outbound_draft WHERE tenant_id=? AND id=?`,
      ctx.tenantId,
      id,
    )
  )[0];
  assert(d, 'NOT_FOUND', 404);
  return d;
}
export async function createDraft(
  env: Env,
  ctx: TenantContext,
  input: DraftInput,
  createdByKind: 'client' | 'operator' | 'founder' | 'agent_tool' = ctx.actor.kind === 'client'
    ? 'client'
    : ctx.actor.roles.includes('founder')
      ? 'founder'
      : 'operator',
) {
  authorize(ctx, 'draft.create');
  const data = draftInput.parse(input),
    id = newId('drf'),
    hash = await contentHash(data),
    now = nowIso();
  await recordAudit(env, ctx, 'draft.create_requested', id, { content_hash: hash });
  await tenantStore(ctx).run(
    tsql`INSERT INTO outbound_draft(id,tenant_id,channel,recipient_label,subject,body,template_version_hash,content_sha256,status,created_by,created_at,updated_at,created_by_kind) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    ctx.tenantId,
    data.channel,
    data.recipient_label,
    data.subject,
    data.body,
    data.template_version_hash,
    hash,
    'draft',
    ctx.actor.user_id,
    now,
    now,
    createdByKind,
  );
  await recordAudit(env, ctx, 'draft.created', id, { content_hash: hash });
  return { id };
}
export async function editDraft(env: Env, ctx: TenantContext, id: string, input: DraftInput) {
  authorize(ctx, 'draft.create');
  const old = await loadDraft(ctx, id);
  assert(!['released_manual', 'sent_manually'].includes(old.status), 'ALREADY_RELEASED', 409);
  const data = draftInput.parse(input),
    hash = await contentHash(data);
  await recordAudit(env, ctx, 'draft.edit_requested', id, { content_hash: hash });
  if (old.approval_id)
    await controlStore(env).run(
      "UPDATE approval_request SET status='superseded' WHERE id=? AND tenant_id=?",
      old.approval_id,
      ctx.tenantId,
    );
  await tenantStore(ctx).run(
    tsql`UPDATE outbound_draft SET channel=?,recipient_label=?,subject=?,body=?,template_version_hash=?,content_sha256=?,status='draft',approval_id=NULL,updated_at=? WHERE tenant_id=? AND id=? AND status NOT IN ('released_manual','sent_manually')`,
    data.channel,
    data.recipient_label,
    data.subject,
    data.body,
    data.template_version_hash,
    hash,
    nowIso(),
    ctx.tenantId,
    id,
  );
}
export async function submitDraft(env: Env, ctx: TenantContext, id: string) {
  authorize(ctx, 'draft.create');
  const d = await loadDraft(ctx, id);
  assert(d.status === 'draft', 'INVALID_STATE', 409);
  assertCleanCopy([d.subject, d.body].join('\n'));
  const approvalId = newId('apr'),
    hash = await contentHash(d);
  await recordAudit(env, ctx, 'draft.submit_requested', id, { content_hash: hash });
  await controlStore(env).run(
    'INSERT INTO approval_request(id,tenant_id,kind,subject_id,content_sha256,status,requested_by,requested_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)',
    approvalId,
    ctx.tenantId,
    'outbound_message',
    id,
    hash,
    'pending',
    ctx.actor.user_id,
    nowIso(),
    new Date(Date.now() + policy.approvalExpiryS * 1000).toISOString(),
  );
  const updated = await tenantStore(ctx).run(
    tsql`UPDATE outbound_draft SET status='awaiting_founder',approval_id=? WHERE tenant_id=? AND id=? AND status='draft' AND content_sha256=?`,
    approvalId,
    ctx.tenantId,
    id,
    hash,
  );
  assert(updated.meta.changes === 1, 'DRAFT_CHANGED', 409);
  await recordAudit(env, ctx, 'draft.submitted', id, { content_hash: hash });
  return { id: approvalId };
}
export function assertRelease(d: Draft, a: Approval, now = Date.now()) {
  assert(a.status === 'approved', 'NO_APPROVAL', 409);
  assert(a.decided_role === 'founder', 'NOT_FOUNDER', 403);
  assertStepUp({ step_up_at: a.step_up_at }, Date.parse(a.decided_at ?? ''));
  assert(Date.parse(a.expires_at) > now, 'APPROVAL_EXPIRED', 409);
  assert(
    d.approval_id === a.id &&
      d.id === a.subject_id &&
      d.tenant_id === a.tenant_id &&
      d.content_sha256 === a.content_sha256,
    'HASH_MISMATCH',
    409,
  );
  assert(d.status === 'awaiting_founder' || d.status === 'approved', 'ALREADY_RELEASED', 409);
}
export async function decide(
  env: Env,
  ctx: TenantContext,
  id: string,
  decision: 'approved' | 'rejected',
) {
  authorize(ctx, 'approval.decide', true);
  const control = controlStore(env);
  const a = await control.first<Approval>(
    'SELECT * FROM approval_request WHERE id=? AND tenant_id=?',
    id,
    ctx.tenantId,
  );
  assert(a && a.status === 'pending', 'NOT_FOUND', 404);
  assert(Date.parse(a.expires_at) > Date.now(), 'APPROVAL_EXPIRED', 409);
  assert(a.kind === 'outbound_message', 'SUBJECT_NOT_IMPLEMENTED', 409);
  const d = await loadDraft(ctx, a.subject_id);
  assert(
    d.approval_id === a.id &&
      d.status === 'awaiting_founder' &&
      d.content_sha256 === a.content_sha256,
    'HASH_MISMATCH',
    409,
  );
  await recordAudit(env, ctx, 'approval.decide_requested', id, { content_hash: a.content_sha256 });
  const result = await control.run(
    "UPDATE approval_request SET status=?,decided_by=?,decided_role='founder',decided_at=?,step_up_at=? WHERE id=? AND tenant_id=? AND status='pending'",
    decision,
    ctx.actor.user_id,
    nowIso(),
    ctx.actor.step_up_at,
    id,
    ctx.tenantId,
  );
  assert(result.meta.changes === 1, 'APPROVAL_CHANGED', 409);
  await recordAudit(env, ctx, 'approval.decided', id, {
    content_hash: a.content_sha256,
    status: decision,
  });
}
export async function release(env: Env, ctx: TenantContext, id: string) {
  authorize(ctx, 'draft.release', true);
  const d = await loadDraft(ctx, id);
  const a = await controlStore(env).first<Approval>(
    'SELECT * FROM approval_request WHERE id=? AND tenant_id=?',
    d.approval_id,
    ctx.tenantId,
  );
  try {
    assert(a, 'NO_APPROVAL', 409);
    assertRelease(d, a);
    assert((await contentHash(d)) === a.content_sha256, 'HASH_MISMATCH', 409);
  } catch (error) {
    await recordAudit(
      env,
      ctx,
      'dispatcher.refused',
      id,
      { reason_code: 'RELEASE_REFUSED' },
      'refused',
    );
    throw error;
  }
  await recordAudit(env, ctx, 'dispatcher.release_requested', id, {
    content_hash: d.content_sha256,
  });
  const result = await tenantStore(ctx).run(
    tsql`UPDATE outbound_draft SET status='released_manual',released_at=? WHERE tenant_id=? AND id=? AND content_sha256=? AND approval_id=? AND status IN ('awaiting_founder','approved')`,
    nowIso(),
    ctx.tenantId,
    id,
    d.content_sha256,
    a.id,
  );
  assert(result.meta.changes === 1, 'ALREADY_RELEASED', 409);
  await recordAudit(env, ctx, 'dispatcher.released', id, { content_hash: d.content_sha256 });
  return {
    status: 'released_manual',
    text: { subject: d.subject, body: d.body, recipient_label: d.recipient_label },
  };
}
