import { readFile } from 'node:fs/promises';
import { policy } from '../packages/schema/src/index';
import { mcpFlagDefaults } from '../packages/schema/src/enums';
import { CHANNEL_ADAPTERS } from '../packages/approvals/src/index';
const checks = [
  ...Object.entries(mcpFlagDefaults).map(([key, value]) => ({
    check: key + '_default_off',
    pass: value === false,
  })),
  { check: 'model_mode_off', pass: policy.modelMode === 'off' },
  { check: 'sending_disabled', pass: CHANNEL_ADAPTERS.size === 0 },
  { check: 'standing_permissions_disabled', pass: !policy.standingPermissionsEnabled },
  { check: 'EU_tenants_disabled', pass: !policy.allowEuTenants },
];
const status = JSON.parse(await readFile('docs/build-status.json', 'utf8')) as {
  productionReady: boolean;
  remaining: string[];
};
for (const check of checks) console.log((check.pass ? 'PASS ' : 'FAIL ') + check.check);
for (const item of status.remaining) console.log('BLOCKED ' + item);
if (!status.productionReady || checks.some((c) => !c.pass)) process.exitCode = 1;
