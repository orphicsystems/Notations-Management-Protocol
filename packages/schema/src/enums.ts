import { z } from 'zod';
export const ToolChannel = z.enum(['http', 'console', 'mcp']);
export type ToolChannel = z.infer<typeof ToolChannel>;
export const ToolOutcome = z.enum(['ok', 'rejected', 'rate_limited', 'ceiling']);
export type ToolOutcome = z.infer<typeof ToolOutcome>;
export const Meter = z.enum([
  'connectors_active',
  'seats',
  'storage_bytes',
  'sync_runs',
  'metric_recomputes',
  'agent_actions',
  'presence_audit_pages',
  'report_renders',
  'briefs_issued',
  'export_jobs',
  'mcp_calls',
  'brief_mcp_calls',
]);
export const ConsentPurpose = z.enum([
  'data_location_disclosure',
  'notation_aggregate_export',
  'model_processing',
  'client_ai_connection',
]);
export const ApprovalKind = z.enum([
  'outbound_message',
  'review_report',
  'brief_release',
  'data_export',
  'tenant_deletion',
  'connector_write_scope',
  'break_glass',
  'aggregate_export',
  'mcp_access',
]);
export const McpScope = z.enum(['brief:read', 'client:read', 'client:draft']);
export const DataClass = z.enum([
  'system',
  'business_metric',
  'business_contact',
  'client_customer_pi',
  'credential_ref',
  'public_source',
  'aggregate',
]);
export type DataClass = z.infer<typeof DataClass>;
export const Segment = z.enum([
  'real_estate',
  'mortgage_insurance_financial',
  'vehicle_broker',
  'business_broker',
  'independent_marketer',
  'influencer',
  'business_coach',
  'subscription_creator',
]);
export const mcpFlagDefaults = Object.freeze({
  mcp_brief_enabled: false,
  mcp_client_global: false,
  mcp_client_enabled: false,
  client_mcp_ruling: false,
});
