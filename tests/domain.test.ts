import { it, expect } from 'vitest';
import { newId, parseId, money, decimalToMinor, redactLog } from '../packages/core/src/index';
import { lintCopy } from '../packages/copy-lint/src/index';
import { coverage, qualityGate, envelope } from '../packages/quality/src/index';
import { grade, type GradeInputs } from '../packages/decisions/src/index';
import { projectCsv, type CsvMapping } from '../packages/connectors/src/index';
import { sessionCookie, assertSessionTime, assertStepUp } from '../packages/auth/src/index';
import {
  assertRelease,
  type Draft,
  type Approval,
  CHANNEL_ADAPTERS,
} from '../packages/approvals/src/index';
import { escapeCsvCell, exportTables } from '../packages/lifecycle/src/index';
import { unzipSync, strFromU8 } from 'fflate';
import { usageState } from '../packages/usage/src/index';
it('newId produces prefixed sortable ids', () => {
  const a = newId('ten'),
    b = newId('ten');
  expect(b > a).toBe(true);
  expect(parseId('ten', a)).toBe(a);
  expect(() => parseId('usr', a)).toThrow('INVALID_ID');
});
it('rejects non-integer minor units', () => {
  expect(() => money(1.01, 'CAD')).toThrow();
  expect(decimalToMinor('12.34')).toBe(1234);
  expect(() => decimalToMinor('1.001')).toThrow();
});
it('drops fields outside the allowlist including body and token', () =>
  expect(
    redactLog({ body: 'private', token: 'private', request_id: 'req_x', status: 200 }),
  ).toEqual({ request_id: 'req_x', status: 200 }));
it.each([
  'certified',
  'certification',
  'calibrated',
  'calibration',
  'traceable',
  'traceability',
  'accredited',
  'accreditation',
  'compliant',
  'compliance',
  'tamper-proof',
  'certifié',
  'étalonné',
  'traçable',
  'accrédité',
  'conforme',
  'inviolable',
  'anonymized',
  'anonymised',
  'anonymisé',
  'Hushline Management Systems',
  'Inc.',
  'edge feed',
  'industrial-grade',
  'guaranteed results',
  'you will earn',
  'you should buy',
  '42 CAD',
])('copy lint flags %s', (word) => expect(lintCopy(word).length).toBeGreaterThan(0));
it('passes clean plain-English copy', () =>
  expect(lintCopy('Your report is ready for review.')).toEqual([]));
it('completeness is the lower of source coverage and record coverage', () => {
  expect(coverage(1, 2, 95, 100).completeness).toBe(0.5);
  expect(coverage(2, 2, 5, 7).completeness).toBeCloseTo(0.714285);
  expect(coverage(1, 1, 1, null).completeness).toBe(0);
});
const gate = {
  schemaFail: false,
  value: 100,
  completeness: 1,
  sourceConflict: false,
  asOf: '2026-10-08T10:00:00.000Z',
  now: Date.parse('2026-10-08T11:00:00.000Z'),
};
it('quality status precedence is fixed and missing values are withheld', () => {
  expect(qualityGate({ ...gate, schemaFail: true, value: null, completeness: 0 })).toBe(
    'SCHEMA_FAIL',
  );
  expect(qualityGate({ ...gate, value: null })).toBe('NO_DATA');
  expect(qualityGate({ ...gate, completeness: 0.9, sourceConflict: true })).toBe('INCOMPLETE');
  expect(qualityGate({ ...gate, sourceConflict: true })).toBe('SOURCE_CONFLICT');
  expect(qualityGate({ ...gate, asOf: null })).toBe('STALE');
  expect(
    envelope({
      metric_id: 'revenue',
      version: 1,
      value: 100,
      unit: 'currency',
      currency: 'CAD',
      as_of: gate.asOf,
      source_coverage: 1,
      record_coverage: 0.8,
      completeness: 0.8,
      definition: 'Total.',
    }).value,
  ).toBeNull();
});
const base: GradeInputs = {
  metricId: 'revenue',
  metricVersion: 1,
  statuses: ['OK'],
  n: 20,
  minN: 10,
  minCountFloor: 3,
  value: 200,
  valueMin: 100,
  changeVsBaseline: 0.3,
  changeThreshold: 0.1,
  deadlineBusinessDays: null,
  sourceOfRecord: true,
  independentOrigins: 1,
  personLevelContent: false,
  isBriefItem: false,
  onDashboard: true,
  hasOpenItem: false,
};
it.each(Array.from({ length: 30 }, (_, n) => [n, (n % 5) + 1] as const))(
  'fixture matrix yields expected grades case %i',
  (_n, expected) => {
    const input = { ...base };
    if (expected === 1) input.n = 2;
    if (expected === 2) input.statuses = ['STALE'];
    if (expected === 3) input.isBriefItem = true;
    if (expected === 4) {
      input.sourceOfRecord = false;
      input.changeVsBaseline = 0.15;
    }
    expect(grade(input).grade).toBe(expected);
    expect(grade(JSON.parse(JSON.stringify(input)))).toEqual(grade(input));
  },
);
it('item below either threshold is not admitted', () => {
  expect(grade({ ...base, value: 99 }).admit).toBe(false);
  expect(grade({ ...base, changeVsBaseline: 0.09 }).admit).toBe(false);
});
it('single non-authoritative origin caps at 4 and flags source confirmation', () =>
  expect(grade({ ...base, sourceOfRecord: false })).toMatchObject({
    grade: 4,
    needsSourceConfirmation: true,
  }));
const mapping: CsvMapping = {
  recordType: 'payment',
  columns: { id: 'source_record_id', when: 'occurred_at', amount: 'amount_minor' },
  currency: 'CAD',
  declaredCount: 1,
};
it('non-allowlisted columns never reach projected storage input', () => {
  const p = projectCsv(
    'id,when,amount,email,extra\nx,2026-10-08T00:00:00.000Z,1234,private@example.test,unwanted',
    mapping,
    'hushline',
  );
  expect(p.rows).toHaveLength(1);
  expect(JSON.stringify(p.rows)).not.toContain('private');
  expect(p.dropped).toBe(2);
});
it('prohibited health column rejects the whole upload', () =>
  expect(() => projectCsv('id,health\nx,private', mapping, 'hushline')).toThrow(
    'PROHIBITED_FIELD',
  ));
it('fan_username sent to a creator tenant is rejected', () =>
  expect(() => projectCsv('id,fan_username\nx,private', mapping, 'creator')).toThrow(
    'PROHIBITED_FIELD',
  ));
it('missing required field quarantines the row with reason and no values', () => {
  const p = projectCsv('id,when,amount\nx,bad_date,1234', mapping, 'hushline');
  expect(p.rows).toEqual([]);
  expect(p.quarantine).toHaveLength(1);
  expect(JSON.stringify(p.quarantine)).not.toContain('bad_date');
});
it('session expires after 30 minutes idle and 8 hours absolute', () => {
  const now = Date.now();
  expect(() =>
    assertSessionTime(
      {
        idle_expires_at: new Date(now - 1).toISOString(),
        absolute_expires_at: new Date(now + 1000).toISOString(),
      },
      now,
    ),
  ).toThrow();
  expect(() =>
    assertSessionTime(
      {
        idle_expires_at: new Date(now + 1000).toISOString(),
        absolute_expires_at: new Date(now - 1).toISOString(),
      },
      now,
    ),
  ).toThrow();
});
it('cookie is HttpOnly, Secure, SameSite=Strict, __Host- prefixed', () =>
  expect(sessionCookie('synthetic')).toMatch(
    /^__Host-hl_session=synthetic; Path=\/; HttpOnly; Secure; SameSite=Strict/,
  ));
it('approval route rejects step-up older than 5 minutes or in the future', () => {
  expect(() => assertStepUp({ step_up_at: new Date(Date.now() - 301000).toISOString() })).toThrow();
  expect(() => assertStepUp({ step_up_at: new Date(Date.now() + 1000).toISOString() })).toThrow();
});
const draft: Draft = {
  id: 'drf_a',
  tenant_id: 'ten_a',
  channel: 'portal_message',
  recipient_label: 'Workspace owner',
  subject: null,
  body: 'Review this draft.',
  template_version_hash: null,
  content_sha256: 'hash',
  status: 'awaiting_founder',
  approval_id: 'apr_a',
};
const approval: Approval = {
  id: 'apr_a',
  tenant_id: 'ten_a',
  kind: 'outbound_message',
  subject_id: 'drf_a',
  content_sha256: 'hash',
  status: 'approved',
  decided_role: 'founder',
  decided_at: new Date().toISOString(),
  step_up_at: new Date(Date.now() - 1000).toISOString(),
  expires_at: new Date(Date.now() + 100000).toISOString(),
};
it('release refuses a non-founder, stale step-up, post-approval edit, expired approval and reused release', () => {
  expect(() => assertRelease(draft, approval)).not.toThrow();
  expect(() => assertRelease(draft, { ...approval, decided_role: 'operator' })).toThrow(
    'NOT_FOUNDER',
  );
  expect(() => assertRelease(draft, { ...approval, step_up_at: '2000-01-01T00:00:00Z' })).toThrow(
    'STEP_UP_REQUIRED',
  );
  expect(() => assertRelease({ ...draft, content_sha256: 'edited' }, approval)).toThrow(
    'HASH_MISMATCH',
  );
  expect(() => assertRelease(draft, { ...approval, expires_at: '2000-01-01T00:00:00Z' })).toThrow(
    'APPROVAL_EXPIRED',
  );
  expect(() => assertRelease({ ...draft, status: 'released_manual' }, approval)).toThrow(
    'ALREADY_RELEASED',
  );
});
it('channel adapter registry is empty in v1', () => expect(CHANNEL_ADAPTERS.size).toBe(0));
it.each(['=formula', '+formula', '-formula', '@formula', '\tformula', '\rformula'])(
  'csv export escapes dangerous prefix %s',
  (v) => expect(escapeCsvCell(v).startsWith('"\'')).toBe(true),
);
it('export includes manifests and excludes credentials', async () => {
  const result = await exportTables(
      {
        source_record: [{ id: 'rec_x', amount_minor: 123 }],
        connector_token: [{ ciphertext: 'secret' }],
      },
      'CREATE TABLE sample(id);',
    ),
    zip = unzipSync(result.bytes);
  expect(Object.keys(zip)).not.toContain('tables/connector_token.jsonl');
  expect(JSON.parse(strFromU8(zip['manifest.json']!)).files).toHaveLength(4);
});
it('credit ceiling pauses optional work and never purchases overage', () =>
  expect(usageState('operator', 250)).toMatchObject({
    alert: 'ceiling',
    optionalJobsPaused: true,
    overageCredits: 0,
  }));
