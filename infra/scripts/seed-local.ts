import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { generateWrappedDek, importKey } from '../../packages/vault/src/index';
import { randomToken, sha256 } from '../../packages/core/src/index';
const secretText = await readFile('workers/api/.dev.vars', 'utf8');
const encoded = secretText
  .split(/\r?\n/)
  .find((line) => line.startsWith('VAULT_KEK_V1='))
  ?.slice('VAULT_KEK_V1='.length);
if (!encoded) throw new Error('Run pnpm dev:secrets first.');
const kek = await importKey(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
function wrangler(args: string[]) {
  const result = spawnSync(
    'pnpm',
    [
      'exec',
      'wrangler',
      ...args,
      '--config',
      'workers/api/wrangler.local.jsonc',
      '--local',
      '--persist-to',
      '.wrangler/state',
    ],
    { stdio: 'inherit', shell: process.platform === 'win32' },
  );
  if (result.status !== 0) throw new Error('Local Wrangler command failed.');
}
for (const binding of ['CONTROL_DB', 'AUDIT_DB', 'TDB_A', 'TDB_B'])
  wrangler(['d1', 'migrations', 'apply', binding]);
await mkdir('.wrangler/generated', { recursive: true });
const now = new Date().toISOString();
// Only --local databases are used; reset synthetic login counters for repeatable browser runs.
const rows: string[] = ['DELETE FROM auth_rate_limit;'];
for (const [id, key, binding] of [
  ['ten_demo_a', 'demoa', 'TDB_A'],
  ['ten_demo_b', 'demob', 'TDB_B'],
]) {
  const { wrapped } = await generateWrappedDek(kek, id!);
  const hex = [...wrapped].map((v) => v.toString(16).padStart(2, '0')).join('');
  rows.push(
    "INSERT OR IGNORE INTO tenant(id,tenant_key,brand,display_name,segment,tier,status,residency,timezone,d1_binding,wrapped_dek,created_at,updated_at) VALUES('" +
      id +
      "','" +
      key +
      "','hushline','Synthetic workspace','business_coach','operator','active','ca','America/Toronto','" +
      binding +
      "',X'" +
      hex +
      "','" +
      now +
      "','" +
      now +
      "');",
  );
}
const code = randomToken(),
  hash = await sha256(code);
rows.push(
  "INSERT INTO invite(id,tenant_id,role,code_hash,created_by,expires_at) VALUES('inv_" +
    crypto.randomUUID() +
    "','ten_demo_a','client_owner','" +
    hash +
    "','system_local','" +
    new Date(Date.now() + 604800000).toISOString() +
    "');",
);
await writeFile('.wrangler/generated/seed-control.sql', rows.join('\n'));
wrangler(['d1', 'execute', 'CONTROL_DB', '--file', '.wrangler/generated/seed-control.sql']);
await writeFile('.wrangler/local-invitation.txt', code + '\n', { mode: 0o600 });
console.log(
  'Synthetic databases initialized. The one-time invitation is in the ignored .wrangler/local-invitation.txt file. No invitation or key values were printed.',
);
