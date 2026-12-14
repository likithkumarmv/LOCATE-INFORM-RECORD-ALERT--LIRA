# Ten-feature implementation audit

This audit refers to the ten product features requested after the LiRA strategy review. The demo uses synthetic cases. It does not claim measured demand, legally certified outcomes, live government integration, or production impact.

| # | Feature | Implemented surface | Verification |
|---|---|---|---|
| 1 | Multi-family correction consequence simulator | Shared-source candidate review shows a separate review/packet consequence for every linked case; fictional eight-family preview | `familyConsequence` unit test; shared-source API tests; browser panel |
| 2 | Personalized household action and expense sheet | Parcel, four goal actions, and editable travel, wage and document estimates | `householdSheet` unit test; browser edits travel and checks total |
| 3 | Separate inheritance, partition, sale and borrowing paths | `goalPathways` runs the twin separately for mutation, partition, sale and loan | Unit test checks four plans and distinct blockers; browser panel |
| 4 | Government return-reason learning | Central reviewer records structured office return reasons with observed or synthetic provenance; organization screen aggregates each reason | API test records a reason and reads its aggregate |
| 5 | Successful valuation example with refusal | Interactive fictional five-sale median and acreage arithmetic shown next to the case's evidence-driven abstention or indicative result | Median and input guard unit tests; browser panel |
| 6 | Early detection from life events and record changes | Selected life event yields a review action; saved evidence changes from the dependency engine produce an alert | Trigger unit test; evidence impact tests; browser panel |
| 7 | Household travel, time and expense measurement | Household sheet estimates expense; central before/after case reports include travel minutes, visits, staff minutes and household INR | API test checks travel-minute delta; dashboard separates provenance |
| 8 | Institutional ROI dashboard | Observed-case staff time value, proposed fee, net scenario and volume economics | ROI unit test; central browser panel |
| 9 | Manual preparation comparison | Paired manual and LiRA-assisted fields; a different central reviewer must verify an observed pair before it enters comparison totals | API test rejects self-review and accepts distinct reviewer; comparison unit test |
| 10 | State expansion framework | State-specific record name and law-review gate plus four rollout checks | State unit test; browser panel |

## Test commands

```powershell
npm run typecheck
npm run lint
npm test
npm --prefix frontend run build
npx tsx scripts/verify-case-browser.ts
```

The browser script creates a fictional local case, inspects the screens, edits a household estimate, runs the what-if comparison, records an evidence baseline, and restores an offline draft. It takes a screenshot; it does not record a video.

## Evidence boundaries

- A shared-source match and consequence preview never changes another family's case automatically. Each case needs its own evidence review, and existing issued-packet invalidation remains case scoped.
- Household costs, comparable sales in the example, pilot pricing, and volume assumptions are illustrative until sourced measurements exist.
- A second reviewer check strengthens a paired comparison. It is still observational and does not establish causal time or cost savings.
- State listing is a rollout framework. Only the supported local workflow can be used without further legal and operational review.
