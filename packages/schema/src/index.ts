import { z } from 'zod';
export const Brand = z.enum(['hushline', 'creator']);
export const Role = z.enum(['client_viewer', 'client_owner', 'operator', 'founder', 'admin']);
export type Role = z.infer<typeof Role>;
export const Evidence = z.enum(['OBSERVED', 'VERIFIED', 'INFERRED', 'UNVERIFIED']);
export type Evidence = z.infer<typeof Evidence>;
export const QualityStatus = z.enum([
  'OK',
  'STALE',
  'INCOMPLETE',
  'SOURCE_CONFLICT',
  'NO_DATA',
  'SCHEMA_FAIL',
]);
export type QualityStatus = z.infer<typeof QualityStatus>;
export const QUALITY_PRECEDENCE = [
  'SCHEMA_FAIL',
  'NO_DATA',
  'INCOMPLETE',
  'SOURCE_CONFLICT',
  'STALE',
  'OK',
] as const;
export const brandSchema = z
  .object({
    key: Brand,
    display_name_placeholder: z.string(),
    app_domain_placeholder: z.string(),
    theme: z.string(),
    copy_set: z.string(),
    data_policy_profile: z.enum(['standard', 'business_numbers_only']),
    pooling_allowed: z.boolean(),
    market_brief_allowed: z.boolean(),
  })
  .superRefine((b, c) => {
    if (
      b.key === 'creator' &&
      (b.pooling_allowed ||
        b.market_brief_allowed ||
        b.data_policy_profile !== 'business_numbers_only')
    )
      c.addIssue({ code: 'custom', message: 'Creator data policy required' });
  });
export const policy = {
  version: 1,
  // ASSUMED: Q-24, Q-31. See docs/assumptions.md.
  completenessMin: 0.95,
  refreshCadenceS: 3600,
  maxAgeS: 7200,
  minimumCount: 3,
  sessionAbsoluteS: 28800,
  sessionIdleS: 1800,
  stepUpS: 300,
  approvalExpiryS: 604800,
  uploadBytes: 10 * 1024 * 1024,
  visibleHighGrades: 5,
  modelMode: 'off',
  allowEuTenants: false,
  standingPermissionsEnabled: false,
  vectorizeEnabled: false,
  presence: { maxPages: 25, maxDepth: 1, minIntervalMs: 1000, maxBytesPerPage: 2000000 },
} as const;
export const recordTypes = [
  'lead',
  'deal',
  'appointment',
  'payment',
  'invoice',
  'refund',
  'renewal',
  'listing',
  'application',
  'vehicle_deal',
  'campaign_spend',
  'campaign_result',
  'client_retainer',
  'content_post_metrics',
  'brand_deal',
  'enrolment',
  'program_completion',
  'subscription_revenue_aggregate',
  'subscriber_count_snapshot',
  'payout',
  'promo_spend',
] as const;
export const sourceInput = z.object({
  source_record_id: z.string().min(1).max(128),
  origin_id: z.string().min(1).max(128),
  record_type: z.enum(recordTypes),
  occurred_at: z.iso.datetime(),
  amount_minor: z.number().int().safe().nullable(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  status: z
    .enum(['open', 'won', 'lost', 'paid', 'unpaid', 'active', 'cancelled', 'completed', 'pending'])
    .optional(),
  count: z.number().int().nonnegative().optional(),
});
export type SourceInput = z.infer<typeof sourceInput>;
export interface SourceRecord extends SourceInput {
  id: string;
  tenant_id: string;
  connector_id: string;
  source_system: string;
  version: number;
  is_current: number;
  content_sha256: string;
  retrieved_at: string;
  recorded_at: string;
  evidence: Evidence;
}
export const draftInput = z
  .object({
    channel: z.enum([
      'email',
      'whatsapp',
      'telegram',
      'sms',
      'social_post',
      'portal_message',
      'letter',
    ]),
    recipient_label: z.string().min(1).max(120),
    subject: z.string().max(160).nullable(),
    body: z.string().min(1).max(20000),
    template_version_hash: z.string().nullable().default(null),
  })
  .strict();
export type DraftInput = z.infer<typeof draftInput>;
export interface MetricEnvelope {
  metric_id: string;
  version: number;
  value: number | null;
  unit: string;
  currency: string | null;
  status: QualityStatus;
  completeness: number;
  source_coverage: number;
  record_coverage: number;
  as_of: string | null;
  evidence: Evidence;
  definition: string;
  reason: string | null;
}
export const tierPolicy = {
  core: {
    allowance: 90,
    managed: false,
    market_brief: false,
    presence_audit: false,
    founder_access: false,
  },
  operator: {
    allowance: 250,
    managed: true,
    market_brief: false,
    presence_audit: false,
    founder_access: false,
  },
  command: {
    allowance: 750,
    managed: true,
    market_brief: true,
    presence_audit: false,
    founder_access: false,
  },
  partner: {
    allowance: 1250,
    managed: true,
    market_brief: true,
    presence_audit: true,
    founder_access: true,
  },
} as const;
export type Tier = keyof typeof tierPolicy;
