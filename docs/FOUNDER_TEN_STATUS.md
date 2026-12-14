# Founder review improvements in LiRA

The ten items refer to the founder assessment. The demo uses synthetic data. The table distinguishes implemented workflow from evidence still needed for real outcomes.

| # | Improvement | Working surface | Verification and limit |
|---|---|---|---|
| 1 | Government intervention prioritization | Central reviewer receives ranked shared-source and return-reason candidates. An eight-family simulator compares sketch review and checklist clarification, with false match and objection controls. | Unit and browser tests. Actual linked cases retain individual review requirements, so the dashboard reports potential workload without declaring case clearance. |
| 2 | Minimum safe expense planner | Household screen separates estimated travel and wages from optional appraisal and extra copy costs, and gives a first enquiry action. | Unit and browser tests. Fees and deadlines require office confirmation. |
| 3 | Evidence-backed valuation range | Case view exposes existing low and high model figures only when at least five reviewed sales and no block support them. Otherwise it gives a refusal reason. | Unit and API tests. Confidence is explicitly uncalibrated pending independent held-out sales. |
| 4 | Family understanding verification | Family-facing comprehension prompt checks whether the person understands to confirm evidence requirements before paying. The existing family page also gathers understanding feedback. | Unit and browser tests. No real-user comprehension rate exists. |
| 5 | Office requirement conflict detection | Central reviewer can record office name and stated requirement. Observed incompatible descriptions for the same code appear as a clarification task. | API and unit tests. Staff must confirm current written instructions. |
| 6 | Private co-heir participation | Existing phone-code personal file, concern and objection flow remains available. The personal file now has a prominent device-hide action. | Existing API safety tests and frontend build. Shared-device safety needs user study. |
| 7 | Informal cultivation history | Staff can record dated reported use with source. The timeline labels each account as reported use, separate from ownership or survey evidence. | API and unit tests. No physical cultivation verified. |
| 8 | Alternative resolution planning | Case twin shows distinct mutation, partition, sale and borrowing paths, sorted by open review steps. | Unit and browser tests. A qualified reviewer decides any legal route. |
| 9 | Independent outcome benchmark | Only observed before-and-after pairs with a different reviewer and cited source enter the benchmark. | Unit and API tests. This remains observational and cannot prove causal savings. |
| 10 | Institutional renewal analysis | The pilot calculator varies useful share of saved time and shows buyer and provider results separately. | Unit and browser tests. Cost and demand assumptions need a paid pilot. |

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm --prefix frontend run build` and `npx tsx scripts/verify-case-browser.ts` to reproduce the synthetic checks.
