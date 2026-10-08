import { it, expect } from 'vitest';
import { fixture } from '../../packages/test-utils/src/database';
import { featureEnabled } from '../../packages/tenant-db/src/index';
import { mcpFlagDefaults } from '../../packages/schema/src/enums';
import app from '../../workers/api/src/index';
it('all mcp flags default to off', async () => {
  const f = await fixture();
  try {
    for (const [key, value] of Object.entries(mcpFlagDefaults)) {
      expect(value).toBe(false);
      expect(
        await featureEnabled(f.env, key, key === 'mcp_client_enabled' ? 'ten_demo_a' : undefined),
      ).toBe(false);
    }
    for (const path of ['/mcp', '/mcp/brief', '/mcp/client'])
      expect((await app.request(path, {}, f.env)).status).toBe(404);
  } finally {
    f.close();
  }
});
