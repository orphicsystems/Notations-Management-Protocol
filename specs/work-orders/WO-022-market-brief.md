# WO-022: Market Brief pipeline v1

| ID | Release | Milestone | Depends on | Size |
|---|---|---|---|---|
| WO-022 | v1 (required before selling Command or Partner) | M3 | WO-012, WO-013 (collection gate), WO-020, WO-021 | two sessions: (a) sources, gate, intake, normalise, extract; (b) scoring, aggregation, release, portal |

## Goal
For each niche, a brief built once from vetted, organisation-level public or aggregated sources: five stages (intake, normalise, translate, extract with entities locked, templated delivery), a fixed schema, reference-free quality scoring, origin collapse, a human sample review, Founder approval, and append-only releases shown only to entitled tenants. Every trend is labelled as discourse, never capability or advice. No model in v1.

## Context and dependencies
- Read: `ARCHITECTURE.md` §6.4; `DATA-MODEL.md` §4.22; `PREAMBLE.md` §5.3, §5.5.
- `workers/brief` has **no** tenant bindings. Publication to tenants happens in `workers/api` by reading released briefs from the brief store.

## Scope
**In:** brief D1 migrations; console pages to manage niches and sources (Founder adds a source only after recording terms URL, review date, reviewer role, licence note, organisation-level confirmation, tier, owner group); stage consumers on separate queues (`brief-intake`, `brief-extract`, `brief-score`, `brief-assemble`); weekly cron; collection gate checks before every fetch (allowlist, robots, terms review not expired, challenge/login/paywall stop); normalisation (UTC `published_at`, `retrieved_at`, language, canonical URL, PII strip, excerpt ≤ 300 chars kept internally); translation stage present but disabled (non-English items `held_language`); deterministic extraction into `BriefItem`; origin collapse; scoring; aggregation with minimum counts and source mix; human sample; `brief_release` approval subject; append-only R2 release; portal page for entitled tenants; optional grade-3 queue items; meter `briefs_issued` per entitled tenant per release; ADR-0019.
**Out:** translation and model summarisation (v2, needs the model policy, Q-3); information-value scoring of items and MDL-based feature scoring (v2, after weekly series exist); social-platform content of any kind; any person-level extraction.

## Files and modules to create
- `packages/brief/src/{sources,intake,normalise,translate,lock,collapse,score,aggregate,assemble,sample,release,subject,index}.ts` and `packages/brief/src/extract/{numbers,dates,orgs,topics}.ts`
- `packages/brief/config/{weights@1.json,topics/<niche>.json,orgs/<niche>.json}` (topic keyword maps and organisation dictionaries; synthetic examples only until the Chairman supplies real niches)
- `workers/brief/src/consumers/{intake,extract,score,assemble}.ts`, `workers/brief/src/cron/weekly.ts`
- `infra/migrations/brief/0002_brief.sql`
- `workers/console/src/routes/brief.ts`, `apps/console/src/pages/{Niches,Sources,BriefReview}.tsx`
- `workers/api/src/routes/brief.ts` (`GET /api/brief/latest`, `GET /api/brief/:version`), `apps/web/src/pages/MarketBrief.tsx`
- `tests/brief/*.test.ts` with synthetic feed and page fixtures as JSON
- `docs/adr/0019-market-brief.md`, `docs/market-brief.md`

## Interfaces and types
`BriefItem` exactly as `DATA-MODEL.md` §4.22, plus:
```ts
export interface ExtractResult { item: Omit<BriefItem, 'id' | 'score_components' | 'section'> | null; quarantineReason?: 'missing_source_url' | 'missing_tag' | 'schema' | 'person_field' }
export function extract(raw: BriefRawItem, niche: NicheConfig): ExtractResult;     // deterministic; regex + dictionaries; never copies prose into the item
export function excerptCheck(item: BriefItem, excerpt: string): boolean;             // every number, date and org in locked_entities appears in the excerpt
export function collapseOrigins(items: BriefItem[], raws: BriefRawItem[]): Map<string, string>; // canonical URL, owner group, near-duplicate text (shingle similarity ≥ 0.9, ASSUMED), syndication markers, mutual citation
export interface ScoreWeights { version: string; origin_diversity: number; source_tier: number; recency: number; schema_completeness: number; consistency: number; corroboration: number }
export function scoreItem(item: BriefItem, ctx: { origins: number; tier: 1 | 2 | 3; ageDays: number }, w: ScoreWeights): BriefItem['score_components'] & { total: number };
export interface TrendAggregate { topic: string; region: string; period: string; item_count: number; origin_count: number; evidence_kind: 'discourse'; source_mix: Record<string, number> } // emitted only when item_count ≥ 3 and origin_count ≥ 2 (ASSUMED)
export const BRIEF_LABEL = 'Describes discourse in public sources. Not a measure of capability. Not advice.';
```
Section rules: `main` only when evidence is `VERIFIED`, corroborated by ≥ 2 independent origins, schema-complete and consistent; otherwise `low_confidence` (labelled) or `held`. No model self-rating. Score components are stored separately in the release JSON with the weights version.

Human sample: before submission, staff review a random 10% of main-section items (minimum 3); outcomes (`agree`, `disagree`, reason) stored in `human_sample_json`; submission blocked until done.

## Steps
1. Migrations and console source management (terms fields required; `next_terms_review_at` = review date + 180 days, ASSUMED).
2. Intake consumer: for each active source, gate check (refusals recorded in `brief_refusal` with reason), `safeFetch` with purpose `brief:<source>`, idempotency on source URL + content hash.
3. Normalise consumer (PII strip before storing the excerpt; non-English → `held_language`).
4. Extract consumer (fixed schema; person fields dropped; quarantine invalid items).
5. Score consumer: origin collapse, excerpt check (VERIFIED or UNVERIFIED), corroboration, components, sections.
6. Assemble consumer: aggregates with minimum counts and source mix, templated draft (label, source-mix statement, period), copy lint, human sample, submit as `brief_release`.
7. On approval: write `releases/<niche>/<version>.json` (never overwrite; earlier hashes unchanged), mark released; portal shows the latest release to tenants whose tier policy has `market_brief` and whose `niche_id` matches; meter `briefs_issued`.

## Acceptance criteria (automated tests; exact names)
- [ ] `tests/brief/gate.test.ts` › `a source whose robots.txt disallows the path is never fetched and the refusal is logged`
- [ ] `tests/brief/gate.test.ts` › `off-allowlist, login, paywall or CAPTCHA sources are refused and logged`
- [ ] `tests/brief/gate.test.ts` › `source with expired terms review is refused`
- [ ] `tests/brief/isolation.test.ts` › `brief worker has no tenant bindings`
- [ ] `tests/brief/extract.test.ts` › `item missing a source url or tag fails validation`
- [ ] `tests/brief/extract.test.ts` › `person names, emails and phone numbers never reach a brief item`
- [ ] `tests/brief/verify.test.ts` › `no excerpt gives UNVERIFIED and keeps the item out of the main section`
- [ ] `tests/brief/verify.test.ts` › `changed locked number fails the consistency check`
- [ ] `tests/brief/collapse.test.ts` › `syndicated copies on two domains count as one origin and do not corroborate`
- [ ] `tests/brief/aggregate.test.ts` › `trend below minimum item or origin count is not emitted`
- [ ] `tests/brief/release.test.ts` › `republishing creates a new version and leaves earlier hashes unchanged`
- [ ] `tests/brief/release.test.ts` › `release requires founder approval and a completed human sample`
- [ ] `tests/brief/release.test.ts` › `every release carries the discourse label and source mix`
- [ ] `tests/brief/entitlement.test.ts` › `operator-tier and core tenants cannot see the brief; command tenant in another niche cannot see it`
- [ ] `tests/brief/model.test.ts` › `pipeline makes zero model calls`
- [ ] `tests/brief/queue.test.ts` › `brief-derived decision items never exceed grade 3`
- [ ] `tests/copy/brief.test.ts` › `brief template passes copy lint and contains no buy, sell or investment wording`

## Security and privacy notes
- Organisation-level sources only; sole-proprietor sites are refused at registration (console requires the organisation-level confirmation and reviewer role).
- Excerpts are internal, PII-stripped, retained 12 months (ASSUMED), never shown to clients.
- Do not ingest research papers or any corpus with text-and-data-mining or AI-training reservations.

## Definition of done
Global definition, plus: `docs/market-brief.md` explains for the Chairman how to add a niche and vet a source.

## Report to return
`PREAMBLE.md` §9, plus: a synthetic sample release JSON; refusal counts by reason from the test run.
