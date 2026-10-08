import { z } from 'zod';
import { assert } from '../../core/src/index';
import { controlStore, releasedBriefExists, type Env } from '../../tenant-db/src/index';
export const Capability = z.enum([
  'dashboard',
  'decision_queue',
  'csv_connector',
  'oauth_connectors',
  'managed_operations',
  'digest_and_letter_drafts',
  'market_brief',
  'presence_audit',
  'creative_direction_workspace',
  'founder_access',
  'data_export',
  'mcp_brief',
  'mcp_client',
]);
export type Capability = z.infer<typeof Capability>;
export async function activeTierPolicy(env: Env, tenantId: string, at = new Date().toISOString()) {
  const row = await controlStore(env).first<{
    allowance_credits: number;
    overage_multiplier: number;
    capabilities_json: string;
    version: number;
  }>(
    'SELECT p.allowance_credits,p.overage_multiplier,p.capabilities_json,p.version FROM tenant t JOIN tier_policy p ON p.tier=t.tier WHERE t.id=? AND t.brand=? AND p.effective_from<=? ORDER BY p.effective_from DESC,p.version DESC LIMIT 1',
    tenantId,
    env.BRAND,
    at,
  );
  assert(row, 'POLICY_UNAVAILABLE', 503);
  assert(
    Number.isSafeInteger(row.allowance_credits) && row.allowance_credits > 0,
    'POLICY_UNAVAILABLE',
    503,
  );
  return {
    ...row,
    capabilities: z.record(z.string(), z.boolean()).parse(JSON.parse(row.capabilities_json)),
  };
}
export async function hasCapability(env: Env, tenantId: string, cap: Capability) {
  const policy = await activeTierPolicy(env, tenantId);
  // Public brief availability is an additional gate; this capability alone never enables MCP.
  if (cap === 'market_brief' || cap === 'mcp_brief') {
    if (policy.capabilities[cap] !== true) return false;
    const tenant = await controlStore(env).first<{ niche_id: string | null }>(
      'SELECT niche_id FROM tenant WHERE id=? AND brand=?',
      tenantId,
      env.BRAND,
    );
    return tenant?.niche_id ? releasedBriefExists(env, tenant.niche_id) : false;
  }
  return policy.capabilities[cap] === true;
}
