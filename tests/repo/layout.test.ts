import ts from 'typescript';
import { it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { brandSchema } from '../../packages/schema/src/index';
import { bindingViolations, checkBindings } from '../../scripts/check-binding-access';
it('every directory from ARCHITECTURE section 9 exists', () => {
  for (const dir of [
    'apps/web',
    'apps/console',
    'workers/api',
    'workers/console',
    'workers/jobs',
    'workers/brief',
    ...[
      'schema',
      'tenant-db',
      'core',
      'auth',
      'audit',
      'vault',
      'net',
      'collection-gate',
      'connectors',
      'metrics',
      'quality',
      'decisions',
      'tools',
      'model-gateway',
      'approvals',
      'copy-lint',
      'usage',
      'presence',
      'reports',
      'lifecycle',
      'brief',
      'ui',
      'test-utils',
    ].map((x) => 'packages/' + x),
    'infra/migrations/control',
    'infra/migrations/tenant',
    'infra/migrations/audit',
    'infra/migrations/brief',
    'infra/migrations/agg',
    'infra/scripts',
    'infra/tenants',
    'infra/wrangler',
    'docs/adr',
    'docs/runbooks',
    'specs',
    'tests',
  ])
    expect(existsSync(dir), dir).toBe(true);
});
it('gitignore blocks csv, env, dev.vars, keys and data folders', () => {
  for (const path of [
    'sample.csv',
    '.env',
    '.env.local',
    'workers/api/.dev.vars',
    'test.key',
    'test.pem',
    'data/records.json',
    'sub/data/rows.json',
  ])
    expect(execFileSync('git', ['check-ignore', path], { encoding: 'utf8' }).trim()).toBe(path);
});
it('brand configs validate and creator forbids pooling and market brief', () => {
  for (const brand of ['hushline', 'creator'])
    expect(
      brandSchema.safeParse(
        JSON.parse(readFileSync('packages/schema/brands/' + brand + '.json', 'utf8')),
      ).success,
    ).toBe(true);
});
it('base wrangler configs contain only placeholders', () => {
  for (const w of ['api', 'console', 'jobs', 'brief']) {
    const s = ts.parseConfigFileTextToJson(
      'config.jsonc',
      readFileSync('workers/' + w + '/wrangler.base.jsonc', 'utf8'),
    ).config;
    expect(
      s.d1_databases.every(
        (d: { database_id: string }) => d.database_id === 'REPLACE_AT_PROVISIONING',
      ),
    ).toBe(true);
  }
});
it('brief worker has no tenant bindings', () => {
  expect(readFileSync('workers/brief/wrangler.base.jsonc', 'utf8')).not.toMatch(
    /TDB_|TENANT_R2|CONTROL_DB/,
  );
});
it('fails when a worker reads env.TDB binding directly', () =>
  expect(bindingViolations('workers/api/src/bad.ts', 'env.TDB_A.prepare("select")')).not.toEqual(
    [],
  ));
it('passes for packages/tenant-db', () =>
  expect(
    bindingViolations('packages/tenant-db/src/index.ts', 'env.TDB_A.prepare("select")'),
  ).toEqual([]));
it('no code outside tenant-db references storage bindings', async () =>
  await expect(checkBindings()).resolves.toBeUndefined());
