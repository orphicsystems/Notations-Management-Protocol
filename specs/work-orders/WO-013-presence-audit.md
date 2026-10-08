# WO-013: Collection gate and presence audit v1 (client's own site only)

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-013 | v1, launch-critical | M1 | WO-007 (jobs), WO-001 (safeFetch) | one session |

## Goal
Audit the client's own website, after the client proves they control the domain, respecting robots.txt as a hard stop, never bypassing logins or challenges, storing findings and feature counts rather than page text. Build the reusable collection gate that the Market Brief will also use.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.6, §12.4; `DATA-MODEL.md` §4.20; `PREAMBLE.md` §5.3.
- Entitlement: `presence_audit` (Partner). Staff (operator assigned, founder) may also run it for a tenant in `review` status as part of the paid review (default pending Q-7).

## Scope
**In:** `packages/collection-gate` (RFC 9309 robots parser and matcher, challenge/login/paywall detection, PII stripper, refusal records); `packages/presence` (domain verification by DNS TXT via DNS-over-HTTPS or `/.well-known/hushline-verify.txt`, crawler, checks, findings); job handler; API and console routes; portal findings page; usage meter `presence_audit_pages`; ADR-0018.
**Out:** social account audits (v2, only through authorized connectors); JavaScript rendering or Browser Rendering (v2); any non-client domain.

## Files and modules to create
- `packages/collection-gate/src/{robots.ts,challenge.ts,pii.ts,refusal.ts,index.ts}`
- `packages/presence/src/{verify.ts,crawl.ts,extract.ts,checks/*.ts,findings.ts,index.ts}`
- `workers/jobs/src/handlers/presenceAudit.ts`
- `workers/api/src/routes/presence.ts` (`POST /api/presence/domains`, `POST /api/presence/domains/:id/verify`, `POST /api/presence/audits`, `GET /api/presence/audits/:id`)
- `workers/console/src/routes/presence.ts`
- `apps/web/src/pages/Presence.tsx`
- `infra/migrations/tenant/0006_presence.sql`
- `tests/presence/*.test.ts` with synthetic HTML fixtures as JSON strings
- `docs/adr/0018-collection-gate.md`, `docs/presence-audit.md`

## Interfaces and types
```ts
export interface RobotsDecision { allowed: boolean; reason: 'allowed' | 'disallowed' | 'robots_unreachable' | 'robots_5xx'; crawlDelayS?: number }
export function robotsDecision(robotsTxt: string | null, status: number | 'network_error', userAgent: string, path: string): RobotsDecision; // 4xx → allowed (no restrictions); 5xx or network error → disallow all
export function detectChallenge(res: { status: number; headers: Headers; bodySample: string }): null | 'captcha' | 'login' | 'paywall' | 'challenge';
export function stripPii(text: string): { text: string; removed: { emails: number; phones: number } };
export interface PresenceLimits { maxPages: 25; maxDepth: 1; minIntervalMs: 1000; maxBytesPerPage: 2_000_000 } // ASSUMED values in config
export const USER_AGENT = 'HushlineAuditBot/1.0 (+https://<placeholder>/bot)';
export interface PresenceCheck { key: string; run(page: ExtractedPage, site: SiteContext): PresenceFindingInput[] }
```
Checks (each produces `severity`, `observed_json` counts or booleans, `recommendation_key` into the copy catalog): `https_enabled`, `http_redirects_to_https`, `title_present_and_length`, `meta_description_present`, `viewport_meta_present`, `single_h1`, `broken_internal_links`, `image_alt_missing_ratio`, `page_weight_kb`, `contact_path_present` (tel:, mailto: or contact form link), `booking_link_present`, `structured_data_present`, `canonical_tag_present`, `sitemap_present`, `privacy_policy_link_present`, `security_headers` (HSTS, CSP presence), `email_domain_posture` (SPF and DMARC TXT records via DNS-over-HTTPS; domain level only).

## Steps
1. Collection gate functions with exhaustive unit tests (RFC 9309 longest-match, `Allow` vs `Disallow`, wildcards, `$`).
2. Domain verification (token generated and shown once; hash stored); re-check before each audit; lapse → `lapsed`.
3. Crawler: robots first (hard stop), homepage plus one level, same host, GET only, no forms, no JavaScript, honours crawl-delay or 1 request per second, stops on challenge/login/paywall, never follows social or external links, records page hashes and extracted features only.
4. Checks and findings; meter one `presence_audit_pages` unit per page fetched.
5. Routes: client_owner may add a domain and request an audit when entitled; operator assigned and founder may run in `review` or entitled tenants; results visible to the tenant.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/presence/robots.test.ts` › `disallowed path is never fetched and the refusal is logged`
- [ ] `tests/presence/robots.test.ts` › `robots 5xx or unreachable means disallow all`
- [ ] `tests/presence/robots.test.ts` › `robots 404 means no restrictions`
- [ ] `tests/presence/verify.test.ts` › `audit refuses an unverified or lapsed domain`
- [ ] `tests/presence/crawl.test.ts` › `crawler never leaves the verified host`
- [ ] `tests/presence/crawl.test.ts` › `login, CAPTCHA or paywall page stops the audit without retry`
- [ ] `tests/presence/crawl.test.ts` › `crawler sends only GET and never submits forms`
- [ ] `tests/presence/crawl.test.ts` › `respects page and depth limits and crawl-delay`
- [ ] `tests/presence/storage.test.ts` › `no page text is stored, only features and hashes`
- [ ] `tests/presence/pii.test.ts` › `email addresses and phone numbers are stripped and counted`
- [ ] `tests/presence/entitlement.test.ts` › `non-partner active tenant cannot request an audit; staff can run one in review status`
- [ ] `tests/copy/presence.test.ts` › `all recommendation copy passes copy lint`

## Security and privacy notes
- Egress purpose `presence:<tenant>` allows only the verified host and the DNS-over-HTTPS resolver.
- Sole-proprietor sites are personal information; this is processor work under the client agreement, limited to the client's own domain.

## Definition of done
Global definition, plus: `docs/presence-audit.md` lists each check in plain English.

## Report to return
`PREAMBLE.md` §9, plus: the user-agent string; the robots matcher's test matrix.
