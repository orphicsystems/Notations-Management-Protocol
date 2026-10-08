import Papa from 'papaparse';
import { z } from 'zod';
import { assert, canonical, newId, nowIso, sha256 } from '../../core/src/index';
import { sourceInput, policy, type SourceInput } from '../../schema/src/index';
import {
  controlStore,
  tenantStore,
  tsql,
  type TenantContext,
  type Env,
} from '../../tenant-db/src/index';
import { authorize } from '../../auth/src/index';
import { recordAudit } from '../../audit/src/index';
export const mappingSchema = z
  .object({
    recordType: sourceInput.shape.record_type,
    columns: z.record(
      z.string(),
      z.enum([
        'source_record_id',
        'origin_id',
        'occurred_at',
        'amount_minor',
        'currency',
        'status',
        'count',
      ]),
    ),
    currency: z.string().regex(/^[A-Z]{3}$/),
    declaredCount: z.number().int().nonnegative(),
  })
  .strict();
export type CsvMapping = z.infer<typeof mappingSchema>;
export const prohibited =
  /(^|_)(health|diagnos\w*|medical|fan\w*|subscriber_name|username|handle|sexual|biometric|sin|ssn|passport|licence_number|card\w*|pan|cvv)(_|$)/i;
const person = /(^|_)(name|first_name|last_name|email|phone|address|dob)(_|$)/i;
const creatorTypes = new Set([
  'subscription_revenue_aggregate',
  'subscriber_count_snapshot',
  'payout',
  'promo_spend',
  'content_post_metrics',
]);
export function projectCsv(csv: string, mapping: CsvMapping, brand: 'hushline' | 'creator') {
  assert(new TextEncoder().encode(csv).length <= policy.uploadBytes, 'UPLOAD_TOO_LARGE', 413);
  const parsed = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: 'greedy',
  });
  assert(!parsed.errors.length && parsed.meta.fields?.length, 'INVALID_CSV', 422);
  assert(
    !parsed.meta.fields.some((f) => prohibited.test(f.trim().replace(/[ -]/g, '_'))),
    'PROHIBITED_FIELD',
    422,
  );
  assert(
    brand !== 'creator' || creatorTypes.has(mapping.recordType),
    'PROHIBITED_RECORD_TYPE',
    422,
  );
  const rows: SourceInput[] = [],
    quarantine: { row: number; fields: string[] }[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  for (const [index, row] of parsed.data.entries()) {
    const projected: Record<string, unknown> = {
      record_type: mapping.recordType,
      currency: mapping.currency,
      amount_minor: null,
    };
    for (const [column, value] of Object.entries(row)) {
      const target = mapping.columns[column];
      if (!target || person.test(column)) {
        dropped++;
        continue;
      }
      projected[target] = ['amount_minor', 'count'].includes(target)
        ? value.trim() === ''
          ? null
          : Number(value)
        : value;
    }
    projected.origin_id ??= projected.source_record_id;
    const result = sourceInput.safeParse(projected);
    if (result.success) {
      assert(!seen.has(result.data.source_record_id), 'DUPLICATE_SOURCE_ID', 422);
      seen.add(result.data.source_record_id);
      rows.push(result.data);
    } else
      quarantine.push({
        row: index + 1,
        fields: result.error.issues.map((i) => String(i.path[0] ?? 'row')),
      });
  }
  return { rows, quarantine, dropped, total: parsed.data.length };
}
export async function ingestCsv(
  env: Env,
  ctx: TenantContext,
  connectorId: string,
  csv: string,
  mapping: CsvMapping,
) {
  authorize(ctx, 'csv.upload');
  const store = tenantStore(ctx),
    control = controlStore(env);
  assert(
    await control.first(
      "SELECT id FROM consent WHERE tenant_id=? AND purpose='data_location_disclosure' AND withdrawn_at IS NULL",
      ctx.tenantId,
    ),
    'DISCLOSURE_REQUIRED',
    409,
  );
  assert(
    (
      await store.sql<{ tenant_id: string }>(
        tsql`SELECT * FROM connector WHERE tenant_id=? AND id=? AND status='active'`,
        ctx.tenantId,
        connectorId,
      )
    ).length,
    'NOT_FOUND',
    404,
  );
  let projected: ReturnType<typeof projectCsv>;
  try {
    projected = projectCsv(csv, mapping, env.BRAND);
  } catch (e) {
    if (String(e).includes('PROHIBITED'))
      await control.run(
        'INSERT INTO incident(id,tenant_id,category,description_code,opened_at,retention_until) VALUES(?,?,?,?,?,?)',
        newId('inc'),
        ctx.tenantId,
        'prohibited_ingest',
        'PROHIBITED_INPUT',
        nowIso(),
        new Date(Date.now() + 731 * 86400000).toISOString(),
      );
    throw e;
  }
  const raw = await store.blobs.putRaw(new TextEncoder().encode(canonical(projected.rows)));
  const batchId = newId('bat'),
    runId = newId('run'),
    at = nowIso();
  await recordAudit(env, ctx, 'csv.ingest_started', batchId, {
    count: projected.rows.length,
    content_hash: raw.sha256,
  });
  const stmts: { sql: ReturnType<typeof tsql>; params: unknown[] }[] = [
    {
      sql: tsql`INSERT INTO sync_run(id,tenant_id,connector_id,started_at,finished_at,status,records_received,records_expected,records_expected_source,records_quarantined) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      params: [
        runId,
        ctx.tenantId,
        connectorId,
        at,
        at,
        projected.quarantine.length ? 'partial' : 'ok',
        projected.rows.length,
        mapping.declaredCount,
        'declared',
        projected.quarantine.length,
      ],
    },
    {
      sql: tsql`INSERT INTO ingest_batch(id,tenant_id,connector_id,run_id,raw_object_key,raw_sha256,mapping_version,declared_row_count,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      params: [
        batchId,
        ctx.tenantId,
        connectorId,
        runId,
        raw.key,
        raw.sha256,
        1,
        mapping.declaredCount,
        ctx.actor.user_id,
        at,
      ],
    },
  ];
  let written = 0,
    unchanged = 0;
  for (const row of projected.rows) {
    const hash = await sha256(canonical(row)),
      system = 'csv:' + connectorId;
    const old = (
      await store.sql<{ tenant_id: string; version: number; content_sha256: string }>(
        tsql`SELECT * FROM source_record WHERE tenant_id=? AND source_system=? AND source_record_id=? AND is_current=1`,
        ctx.tenantId,
        system,
        row.source_record_id,
      )
    )[0];
    if (old?.content_sha256 === hash) {
      unchanged++;
      continue;
    }
    if (old)
      stmts.push({
        sql: tsql`UPDATE source_record SET is_current=0 WHERE tenant_id=? AND source_system=? AND source_record_id=? AND is_current=1`,
        params: [ctx.tenantId, system, row.source_record_id],
      });
    stmts.push({
      sql: tsql`INSERT INTO source_record(id,tenant_id,connector_id,run_id,batch_id,connector_version,source_system,source_record_id,origin_id,record_type,version,is_current,occurred_at,retrieved_at,recorded_at,amount_minor,currency,status,attributes_json,content_sha256,raw_object_key,evidence) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      params: [
        newId('rec'),
        ctx.tenantId,
        connectorId,
        runId,
        batchId,
        '1',
        system,
        row.source_record_id,
        row.origin_id,
        row.record_type,
        (old?.version ?? 0) + 1,
        1,
        row.occurred_at,
        at,
        at,
        row.amount_minor,
        row.currency,
        row.status ?? null,
        canonical(row.count === undefined ? {} : { count: row.count }),
        hash,
        raw.key,
        'OBSERVED',
      ],
    });
    written++;
  }
  for (const q of projected.quarantine)
    stmts.push({
      sql: tsql`INSERT INTO quarantine(id,tenant_id,batch_id,row_index,reason_code,field_names_json,created_at) VALUES(?,?,?,?,?,?,?)`,
      params: [newId('qrn'), ctx.tenantId, batchId, q.row, 'SCHEMA_FAIL', canonical(q.fields), at],
    });
  await store.batch(stmts);
  await recordAudit(env, ctx, 'csv.ingested', batchId, {
    count: written,
    content_hash: raw.sha256,
  });
  return {
    batchId,
    received: projected.rows.length,
    written,
    unchanged,
    quarantined: projected.quarantine.length,
    droppedColumns: projected.dropped,
  };
}
