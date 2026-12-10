# LiRA verification report

Verified locally on Windows with Node.js 24.19.0, npm 11.17.0, Java 25, Firestore emulator Standard, Poppler, Tesseract 5 and Edge Chromium. Emulator Auth and Firestore used the fictional `demo-lira` project. The hosted workflow is included for use when the repository is pushed.

## Reproducible results

| Check | Local result |
| --- | --- |
| Clean `npm ci`, lint, strict TypeScript and compiled build | Completed using the pinned lockfile |
| Unit and HTTP contract tests | 15 passing, including jurisdiction-scoped legal references, the India directory, mocked Lyzr contract and Kannada date formatting |
| Firestore Rules | Anonymous and signed-in clients denied direct read, list and patch |
| Firebase integration | 4 scenarios plus the suite, using real emulator-issued ID tokens and Firestore transactions |
| HTTP end to end | Four passing checks, including three journeys, PDF and OCR checks, and separate process restart. Warm local p95 was 133 ms across 18 assigned reads in the 13 December demo rehearsal. |
| OpenAPI | Generated and validated as OpenAPI 3.1 with 57 paths and 60 operations |
| Desk CLI | Seeded 30 cases, exported three packets, verified the sandbox receipt, and replayed it from an exported emulator snapshot |
| Independent lab | Four Python tests, ten exact CPU queues, ten local Aer experiments |
| Cloud provider work | Disabled for the run. No Gemini, Lyzr, QpiAI or IBM request was sent. Lyzr used a mocked transport test. |

The runtime dependency audit reported zero findings. The full audit reported 21 findings in development tooling, including one high-severity transitive archive dependency. The local emulator and build tools stay out of runtime packaging.

Selected command output

```text
Seeded 30 synthetic cases, 3 goals, 2 policy packs and 8 emulator seats.
INDIA · official-source directory for 28 states and 8 union territories
PLAN · READ_GOAL → LOAD_TYPED_REFS → CHECK_PACK → PLAN_QUESTION → REPLAN_ONCE · REVIEW_REQUIRED
INHERIT · parcel 42/2 / 42/2A and exact extent conflict · dated source update · internal reminder
SELL · title and survey enquiry · BORROW · INR 14.7–16.8 lakh LOW · enquiry only
ACKED_SANDBOX
Generated OpenAPI route paths: 57
packages/contracts/openapi.json: OK
```

The reference schedule has utility 13, objective -13, penalty 27 and two tied optima. The exact solver selects A0 and B1 after applying the deterministic tie-break. Qiskit Aer completed all ten local comparisons. These results describe a synthetic scheduling exercise.

## Official government source benchmark

The December 9 run used the same collection snapshot across three rounds. The snapshot contains 34 cataloged URLs, of which 13 yielded 52 indexed PDF pages or web sections. The test runner grades the Fastify route with one expected result per check and verifies jurisdiction, source URL and extraction status on returned citations.

| Check | Baseline | First upgrade | Final |
| --- | ---: | ---: | ---: |
| Official URL, collection status and indexed count | 34/34 | 34/34 | 34/34 |
| Expected citation or PDF page in the first three results | 71/74 | 73/74 | 74/74 |
| Zero results for an absent quoted phrase | 0/36 | 36/36 | 36/36 |
| Zero results for unrelated terms | 1/12 | 12/12 | 12/12 |
| **Total** | **106/156** | **155/156** | **156/156** |

The citation questions covered Telangana (22), Puducherry (19), Andhra Pradesh (13), Karnataka (8), Kerala (6) and Tamil Nadu (6). The first upgrade required quoted phrases to appear together, reduced weak matches, and ranked distinctive terms and phrases higher. The second recovered short acronym searches phrased as questions. All three reports record each query, its expected citation and the actual results in `artifacts/benchmark`.

The final grade is a regression result on the corpus used to tune search. The 34 source checks include unavailable sources and verify that LiRA reports their actual collection status. The benchmark leaves nationwide legal coverage, legal interpretation, and real parcel-level accuracy unmeasured. The separate emulator run passed all four checks using synthetic case records, including scanned-image OCR, parcel and extent conflicts, advisory packets, and sandbox receipt replay.

## Day 2 case guidance

The assigned case checklist and explanation now return the item, agency, question, evidence and original readings in a shared response structure. The emulator story verified the distinct recorded holder and declared relationship, the sale survey route for `42/2` versus `42/2A`, the lender enquiry, the low-confidence fictional ₹14.7–16.8 lakh range, and the separate thin-sample abstention. It checked that the English and Kannada sale responses carried the same decision and evidence, and that stale documents and expired packs still produced a question. The story saved the sample projections in `artifacts/e2e/inform.json`.

The Day 2 run passed 17 unit and HTTP contract tests, all four HTTP end-to-end checks, the Firebase integration suite, and all 156 official-source benchmark checks. TypeScript build, lint and OpenAPI validation passed. The Lyzr rehearsal made one call through a mocked transport using synthetic data. Kannada phrasing has automated coverage and still needs human review.

## Locate and Inform simulation benchmark

The 100 scenarios use fictional records. The runner uses local Poppler and Tesseract for document inputs and the Fastify API with an in-memory store for review, checklist and valuation scenarios. The same benchmark inputs and expected outcomes were used for all three scored runs. Each JSON report contains the input, expected and actual result, pass or fail grade, and elapsed time for each scenario.

| Scenario group | Baseline | Locate upgrade | Final |
| --- | ---: | ---: | ---: |
| PDF field extraction | 10/12 | 12/12 | 12/12 |
| OCR of generated scan variants | 10/10 | 10/10 | 10/10 |
| Parcel and area comparisons | 14/20 | 20/20 | 20/20 |
| Review permissions and source pointers | 8/8 | 8/8 | 8/8 |
| Kannada and English guidance | 33/36 | 33/36 | 36/36 |
| Range and abstention | 14/14 | 14/14 | 14/14 |
| **Total** | **89/100** | **97/100** | **100/100** |

| Baseline regression cases | Change |
| --- | --- |
| SIM-007 and SIM-008 | Recognize abbreviated survey labels and the explicit land extent label. |
| SIM-029, SIM-030 and SIM-032 | Accept spacing around parcel subdivisions and suffixes and accept a full-width slash. Preserve the original readings and keep letter suffixes significant. |
| SIM-038 through SIM-040 | Compare compound area with a comma or conjunction and square feet written as `sq. ft.` using exact conversion. |
| SIM-059, SIM-071 and SIM-083 | Route a current RTC's unresolved area to the revenue office with one question. Retain the distinction between an unresolved reading and a confirmed disagreement. |

Run `npm run test:locate-inform -- final` to repeat the benchmark. Reports are written under `artifacts/benchmark` as `locate-inform-baseline.json`, `locate-inform-locate-upgrade.json`, and `locate-inform-final.json`. The comparison measures regression performance on the scenarios used to guide the fixes. The generated images are controlled variants of a fictional record. Real parcel accuracy and performance across the variety of forms used by government offices remain unmeasured.

## Case-study changes

The Firebase integration suite verified records pagination, audience checks, historical review after an evidence change, a numeric range aging out after approval, and the unresolved-reading sandbox gate. It also confirmed that an independent sandbox acknowledgement appears separately from any advisory packet. The 100 Locate and Inform simulations and 156 official-source checks passed again.

## Day 3 record verification

The demo discovers each newly issued packet through the scoped records endpoint and checks its revision and packet hash against the retrieved snapshot. It writes the decision, evidence digest, packet hash and next question to `record.json` alongside the three A4 files. The new applicant packet uses a concrete next question, keeps permitted original readings with source page references, and excludes readings tied to restricted evidence.

Firebase integration recovered a recorded decision after rebuilding the API, rejected a reason that did not match the decision, preserved an explicit decline, denied an unassigned user’s packet and PDF requests, and blocked an approved packet after a material edit. The 18 unit and API tests, 100 Locate and Inform simulations, 156 official-source checks and OpenAPI validation passed.

All four end-to-end tests passed on the final run. The demo produced three tagged, single-page A4 packets. The inheritance PDF retained its embedded Kannada font, survey question and original disputed suffix. The lender PDF kept its range and receipt footer together after the print layout was adjusted.

### Day 3 simulation benchmark

All three runs used the same 28 scenarios and expected results. The Fastify API used an in-memory store with synthetic case and staff records. The print scenarios used local Chromium for the actual A4 documents, and an injected printer for the timing-sensitive render races.

| Check | Baseline | Projection check | Final |
| --- | ---: | ---: | ---: |
| Decisions and retries | 9/9 | 9/9 | 9/9 |
| History and access | 8/8 | 8/8 | 8/8 |
| Packet release | 5/7 | 6/7 | 7/7 |
| PDF and render-time checks | 3/4 | 4/4 | 4/4 |
| **Total** | **25/28** | **27/28** | **28/28** |

- `REC-22` exposed a changed stored projection that still appeared available. LiRA now recomputes the snapshot hash before retrieval and flags the record for review.
- `REC-28` changed the stored projection while the PDF was rendering. LiRA rechecks the hash before delivering the bytes and rejects an inconsistent packet.
- `REC-23` pointed a stored local receipt at the wrong packet. LiRA now verifies the receipt’s packet ID, kind, issuance time and locale before release.

The comparison measures behavior on the fixed scenarios, including injected storage faults. Run `npm run test:record -- final` and inspect each expected and actual result in `artifacts/benchmark/record-final.json`.

## Day 4 Alert verification

The case timeline and alerts endpoint return the earliest scheduled internal reminder, the most recently checked verified source update, and the latest sandbox handoff. The summary uses a separate bounded lookup for each item, so requesting one event per page does not hide follow-up information. Source date text, verification time, internal due time and receipt time each have their own fields.

The Firebase integration test covered two reminders, a duplicate source submission, an invalid calendar date, the queued handoff, the independent acknowledgement, and the API restart. It advanced the test clock to the exact due time and checked that the refresher preserved the original source date and receipt. Unassigned and receiver accounts could not read the summary. All nine integration checks and 18 unit and API tests passed. The generated OpenAPI contract validated successfully.

The clean end-to-end run passed all four tests, including dropping the enqueue response and retrying after restarting the API. A second clean run produced the three demo PDFs, `alert.json` and `reference.json` under `artifacts/demo` with model providers disabled. The replay command imported the exported emulator snapshot and recovered the original reminder time, verified source date and acknowledgement ID and time. The end-to-end, demo and replay logs are under `artifacts/demo/verification`.

### Day 4 simulation benchmark

Three runs used the same 30 fixed scenarios with a controlled clock, synthetic records, and the Fastify API. The suite covered eight reminder cases, ten source update cases, and twelve sandbox and restart cases.

| Round | Score | Change |
| --- | ---: | --- |
| Baseline | 26/30 | Pending handoff reads missed stale revisions, the sandbox pause and reviewer assignment loss. A mismatched receipt key still produced an acknowledgement. |
| Handoff check | 29/30 | The timeline and action details reuse receiver availability checks for queued handoffs. |
| Final | 30/30 | Receipt reads verify the expected key and scope. An invalid or missing acknowledgement is shown as `UNKNOWN_RESULT`. |

The simulator replaces the API instance over the same test store for restart cases. It also injects inconsistent stored receipts to exercise recovery. Per-case reports are saved as `artifacts/benchmark/alert-baseline.json`, `alert-handoff-check.json` and `alert-final.json`.

## Acceptance IDs

Day 1 OCR comparison used six runs of the synthetic mutation photo at two contrast and JPEG settings. The bundled official Tesseract fast models read both target fields in all runs, with a median of 386 ms. The official best models recovered the same 12 of 12 fields with a 578 ms median. Both dropped the trailing A on a separate Kannada print scan in single-block mode. Sparse-text mode with the fast models recovered the exact suffix and Kannada area, and retained both values on the normal and faded JPEGs. Review against the document remains required. Record quality and script coverage still need a broader benchmark.

| ID | Backend evidence and remaining acceptance |
| --- | --- |
| T01 | Three distinct readiness paths, reviewed packets and a runnable CLI story. |
| T02 | Exact Kannada/English area normalization, separate survey suffixes and both source strings retained. |
| T03 | Real Poppler parsing, Tesseract OCR on a generated image, blank-image fallback, byte/page limits, media mismatch and suspicious PDF rejection. |
| T04 | Checked source page and pointer, assigned case scope and role denial on critical field confirmation. |
| T05 | Stale source and expired pack yield typed unmet conditions or questions-only guidance. |
| T06 | Concurrent writes against one ETag yield success and 412. |
| T07 | Separate operator and reviewer, exact digest, revision scope and receiver-time expiry. |
| T08 | Dropped response after commit, API process restart, two enqueue retries and stable result. |
| T09 | Receiver sees only the approved coded question and sandbox scope. |
| T10 | Direct client Rules, cross-tenant hiding, Firebase token audience, Auth revocation and assignment loss. |
| T11 | Anonymous help response stays invariant and creates no audit or case change. Field confidentiality observation is planned. |
| T12 | Published walk-in and alternate contracts exercised. Shared-phone, venue, queue and printer field rehearsal is planned. |
| T13 | Kannada text, embedded font, structured no-phone assistance and staff read-back. Native-language review and target comprehension measurement are planned. |
| T14 | Local operation with no model keys, explicit authority failure and rate limit. Actual host outage and quota rehearsal are planned. |
| T15 | Golden V01 INR 14.7–16.8 lakh, V02 thin, V03 conflict, and V04 invalid or dispersed inputs. Abstention omits bounds. |
| T16 | Exact supplied source date, checked time and timezone where supplied. Internal schedule is a distinct object. |
| T17 | Advisory packet, local receipt, sandbox acknowledgement, official-source update and internal reminder have separate kinds. |
| T18 | Closure, encrypted metadata export, controlled restore, hold, purge and denied post-deletion restore. Real recovery drill is planned. |
| T19 | Tagged A4, embedded Kannada font, grayscale raster checks and visual sample review. Physical printer and assistive technology checks are planned. |
| T20 | Deterministic no-model path, malformed output and quota failures, two-call revision cap and 12-second provider timeout. |
| T21 | Signed pagination, assisted response contracts and warm local read timing. Future client WCAG and hosted load remain planned. |
| T22 | Automated authorization and custody checks. Independent pilot confidentiality and OS-level controls remain planned. |
| T23 | Live numeric output stays blocked. Qualified review and held-out coverage and error measurement are planned. |

## Additional checks

| ID | Evidence |
| --- | --- |
| B01 | Client Rules and self-grant endpoints deny escalation. |
| B02 | Revoked assignment and token cannot use a saved result. |
| B03 | Same idempotency key with different content produces 409. |
| B04 | Hosted upload is rejected before multipart parsing. |
| B05 | The worker deletes its temp entries. Persisted source data contains bounded structured metadata. |
| B06 | A stale queued task is invalidated before acknowledgement. |
| B07 | Exact repeatability, P10/P90 and INR minor units. |
| B08 | Concurrent acknowledgements resolve to one receipt. |
| B09 | Bounded planning calls, parser wall-clock limits and deterministic fallback. |
| B10 | Static request validation and independently validated OpenAPI. |
| B11 | Deleted records cannot be restored through the normal workflow. |
| B12 | Cloud configurations are blocked in CI. Only fixed fixture IDs reach the model port. |
| B13 | Full local Auth/Firestore CLI and separate receiver. |
| B14 | Exact versus Ising equivalence, rejected incompatible samples and cloud quota gates. |
| B15 | Local assets, redacted route logs and disabled external defaults. Real OS egress and custody are release checks. |

