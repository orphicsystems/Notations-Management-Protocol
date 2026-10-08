# Assumptions and design gaps

This is a development implementation, not a completed production platform. The supplied specification remains the target. Original source documents are preserved under `specs/`; their embedded directions to a future coding assistant are not treated as additional user messages.

| Value                                             | Current default                                        | Location                          | Status                                       | Question        |
| ------------------------------------------------- | ------------------------------------------------------ | --------------------------------- | -------------------------------------------- | --------------- |
| Completeness minimum                              | 0.95                                                   | packages/schema/src/index.ts      | ASSUMED                                      | Q-24            |
| Refresh / max age                                 | 3600 / 7200 seconds                                    | packages/schema/src/index.ts      | ASSUMED                                      | Q-24            |
| Minimum decision count                            | 3                                                      | packages/schema/src/index.ts      | ASSUMED                                      | Q-24            |
| Visible high grades                               | 5                                                      | packages/schema/src/index.ts      | ASSUMED                                      | Q-24            |
| Approval lifetime                                 | 7 days                                                 | packages/schema/src/index.ts      | ASSUMED                                      | Q-31            |
| CSV size                                          | 10 MiB                                                 | packages/schema/src/index.ts      | ASSUMED                                      | Q-31            |
| Credit rates                                      | 1 per implemented event                                | packages/usage/src/index.ts       | ASSUMED                                      | Q-5             |
| Credit overage multiplier                         | 1.5                                                    | packages/usage/src/index.ts       | ASSUMED                                      | Q-6             |
| Dashboard currency/window                         | CAD, trailing 30 days                                  | packages/metrics/src/dashboard.ts | DEVELOPMENT ONLY; full configuration pending | Q-24            |
| Brand                                             | Hushline Management; creator identity is a placeholder | packages/schema/brands            | PROPOSED                                     | Q-12, Q-19      |
| Disclosure                                        | local synthetic testing only                           | workers/api/src/application.ts    | DRAFT; real-data gate closed                 | Q-11            |
| Deployment                                        | disabled; no resources created                         | scripts/readiness-check.ts        | INTENTIONAL                                  | Q-32            |
| Models, EU tenants, standing approvals, Vectorize | off                                                    | packages/schema/src/index.ts      | Package defaults                             | Q-3, Q-11, Q-26 |

New v2 prerequisite assumptions:

| Value                              | Default                                                                      | Location                                                    | Status                    |
| ---------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------- |
| Per-actor tool limit               | 60/minute; 1,000/day                                                         | packages/schema/limits.json                                 | ASSUMED Q-48              |
| Per-tenant tool limit              | 3,000/day                                                                    | packages/schema/limits.json                                 | ASSUMED Q-48              |
| Per-tenant draft admissions        | 10/hour                                                                      | packages/schema/limits.json                                 | ASSUMED Q-48              |
| Tool request / row limit           | 64 KiB / 200 rows                                                            | packages/schema/limits.json                                 | ASSUMED Q-48              |
| MCP capabilities                   | Core off; other tier flags in config, with release/enablement gates separate | packages/schema/tiers.json                                  | ASSUMED Q-43              |
| MCP global/tenant flags and ruling | off / absent                                                                 | packages/schema/src/enums.ts and additive control migration | Not approved or enabled   |
| Credit month                       | Tenant's IANA calendar month                                                 | packages/usage/src/periods.ts                               | Specification requirement |

No hardware, installed systems, real clients, prices, calibration records, or production qualifications were inferred.
