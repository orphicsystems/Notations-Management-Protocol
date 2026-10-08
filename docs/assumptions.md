# Assumptions and design gaps

This is a development implementation, not a completed production platform. The supplied specification remains the target. Original source documents are preserved under `specs/`; their embedded directions to a future coding assistant are not treated as additional user messages.

| Value                                             | Current default                                        | Location                       | Status                                  | Question        |
| ------------------------------------------------- | ------------------------------------------------------ | ------------------------------ | --------------------------------------- | --------------- |
| Completeness minimum                              | 0.95                                                   | packages/schema/src/index.ts   | ASSUMED                                 | Q-24            |
| Refresh / max age                                 | 3600 / 7200 seconds                                    | packages/schema/src/index.ts   | ASSUMED                                 | Q-24            |
| Minimum decision count                            | 3                                                      | packages/schema/src/index.ts   | ASSUMED                                 | Q-24            |
| Visible high grades                               | 5                                                      | packages/schema/src/index.ts   | ASSUMED                                 | Q-24            |
| Approval lifetime                                 | 7 days                                                 | packages/schema/src/index.ts   | ASSUMED                                 | Q-31            |
| CSV size                                          | 10 MiB                                                 | packages/schema/src/index.ts   | ASSUMED                                 | Q-31            |
| Credit rates                                      | 1 per implemented event                                | packages/usage/src/index.ts    | ASSUMED                                 | Q-5             |
| Credit overage multiplier                         | 1.5                                                    | packages/usage/src/index.ts    | ASSUMED                                 | Q-6             |
| Dashboard currency/window                         | CAD, trailing 30 days                                  | workers/api/src/application.ts | DEVELOPMENT ONLY; configuration pending | Q-24            |
| Brand                                             | Hushline Management; creator identity is a placeholder | packages/schema/brands         | PROPOSED                                | Q-12, Q-19      |
| Disclosure                                        | local synthetic testing only                           | workers/api/src/application.ts | DRAFT; real-data gate closed            | Q-11            |
| Deployment                                        | disabled; no resources created                         | scripts/readiness-check.ts     | INTENTIONAL                             | Q-32            |
| Models, EU tenants, standing approvals, Vectorize | off                                                    | packages/schema/src/index.ts   | Package defaults                        | Q-3, Q-11, Q-26 |

No hardware, installed systems, real clients, prices, calibration records, or production qualifications were inferred.
