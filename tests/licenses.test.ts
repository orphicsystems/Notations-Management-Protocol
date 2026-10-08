import { it, expect } from 'vitest';
import { licenseAllowed } from '../scripts/licenses-check';
it.each(['GPL-2.0', 'GPL-3.0-only', 'AGPL-3.0', 'LGPL-3.0-or-later', 'SSPL-1.0', 'UNKNOWN'])(
  'rejects unsupported runtime license %s',
  (license) => expect(licenseAllowed(license, true)).toBe(false),
);
it('MPL is allowed only for tools', () => {
  expect(licenseAllowed('MPL-2.0', false)).toBe(true);
  expect(licenseAllowed('MPL-2.0', true)).toBe(false);
});
it('SPDX conjunction cannot hide a forbidden license', () =>
  expect(licenseAllowed('Apache-2.0 AND LGPL-3.0-or-later', false)).toBe(false));
