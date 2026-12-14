# LiRA project handoff

## Continuation results

Latest continuation: the Firebase integration suite passed nine tests. SMS attempts with unknown provider acceptance now pause automatic progression and can be reconciled by a central reviewer. Accepted messages with no delivery receipt become visible for review after two minutes. Focused SMS tests passed, with real-provider behavior unverified. A new complete `npm test` run and final checks were started after these changes; collect their results or rerun them. The earlier 166-test result below predates the SMS changes.

The interrupted tests subsequently passed. After further changes, `npm test` passed 166 tests and `npm run test:e2e` passed seven tests, including OCR on a page with native text and an embedded image. OpenAPI generation, backend and frontend type checks, and lint passed. The emulator integration suite is being rerun.

Since the prior update, LiRA stores accepted call-provider references encrypted and shows them only to central reviewers. Same-day confirmation review flags are bound to the reviewed people and confirmation times. Changing land details clears the previous comparable-sale approval. Mixed native/image PDF pages receive OCR and retain conflicting readings. Source-import job responses expose an `extractionIncomplete` indicator. The case list no longer silently stops at 500, and the overview checks required contacts individually. Real-data free-text AI calls through the identified gateway routes are blocked before transmission.

The fictional graphical case list was observed in Edge with two heirs confirmed, one not reached, and the case incomplete. Accessibility capture failed twice when opening the case, so the complete graphical walkthrough remains unverified. Ten AI review roles reassessed the work with scores between 6.5 and 7.5 out of 10. No score of 9 is established. Remaining important gaps include provider acceptance before a reference is saved, SMS recovery, scale-to-zero Cloud Tasks recovery, unverified valuation inputs and model calibration, OCR processing limits, proxy and MFA configuration, and full graphical accessibility and document-output rehearsal. The user cannot perform field visits.

## Update after interrupted work

This section records the latest work and takes precedence over the earlier baseline below. The owner interrupted the work and requested this handoff. The requested minimum score of 9 in every area has not been reached. Continue the implementation and verification from the existing working tree.

The local branch is still `feat/v2-heir-centric` at commit `c4fb60d`. The new changes described here are **uncommitted and unpushed**. `HANDOFF.md`, `scripts/demo-web-seed.mjs`, and older project notes are untracked. Preserve all existing changes and untracked notes. Do not reset the checkout.

### Changes made in this round

- **Cloud Tasks and call recovery:** `apps/api/adapters/gcp.ts` stages named tasks in a transactional Firestore outbox. The app flushes it at startup and periodically while an instance runs. Uncertain call attempts pause automatic outreach and a central reviewer can record a provider-confirmed outcome via the reconciliation route and staff UI. Twilio and Bolna timeout, server-error and malformed-success paths remain unknown rather than automatically becoming failed calls. Focused outbox, reconciliation and provider timeout tests passed during development. Actual providers and Cloud Tasks have not been exercised.
- **Valuation:** comparable sales now include staff-entered source, village and land class. Missing or mismatched fields cause exclusion with a reason, and at least five qualifying sales plus explicit second-person review are required to show a range. Existing legacy sales without the fields abstain. Lender dossier and guest reads were refactored to use a consistent transactional snapshot. Focused valuation and snapshot-race tests passed. Inputs remain staff assertions, and adjustment factors remain uncalibrated.
- **OCR:** source imports report page-by-page native-text and OCR coverage and candidate truncation. The CLI displays coverage warnings. Targeted mixed text/scanned PDF and candidate-cap tests passed. OCR still processes at most three scanned pages, and the separate React image OCR screen does not consume the PDF coverage metadata.
- **Demo:** `npm run demo:web:seed` creates a fictional case against the local practice desk and asserts incomplete readiness, survey mismatch and valuation abstention. It runs simulated calls and records the not-reached decision using operator and central-reviewer roles. Each run creates a new case and can leave a partial case after failure. It was verified against a local emulator on port 4320. `docs/DEMO.md` describes the flow. Local browser access was unavailable, so the graphical journey and bilingual screens were not visually rehearsed.
- **Other fixes:** confirmed heirs with a legacy missing identity tier remain incomplete. The UI labels acres and guntas separately. Live AI voice-triage transcripts are blocked before provider transmission because names and addresses cannot be reliably removed. Fixture voice triage still works.
- OpenAPI was regenerated with `npm run openapi:generate`. A combined backend typecheck, frontend typecheck and lint command completed successfully before the interruption. Repeat these checks after any further edits.

### Verification in progress at interruption

- A fresh `npm test` was running as command session `74078`. An earlier run had one failed dossier fixture after the stricter valuation change. The fixture was corrected and its targeted rerun passed. The fresh full-suite result has not yet been collected.
- `npm run test:e2e` was running as command session `25114`. Its new mixed-text/scanned PDF and candidate-truncation tests had passed, while the rest of the suite was still in progress. If sessions are unavailable in the next turn, rerun both commands. Run emulator-based suites one at a time, and avoid terminating unrelated user processes.
- The last changes have not received a full browser walkthrough, real-provider test, independent legal review or field validation. The user cannot conduct field visits.

### Independent review and outstanding issues

Ten independent AI reviews were performed in this round. Initial scores were product 7, security 6, outreach 6.5, valuation 6, OCR 6, lending 6, inheritance 6, usability 6, AI 5.5 and graphical demo 6.5 out of 10. Several fixes followed these reviews, but the reviewers have not all rescored the final state. Do not infer or invent a 9/10 score.

Continue with these findings:

1. **Live outreach:** outbox flushing requires an awake instance or external wake-up. Provider call references are not reliably persisted for matching after restart. SMS dispatch can still be lost after an attempt is committed. The local queue's two-minute lease lacks renewal or execution fencing. Confirm the new uncertain-call logic under real provider and Firestore fault conditions when feasible.
2. **Valuation and lending:** sale authenticity, actual geographic and property comparability, and valuation adjustments remain unverified. The five-sale threshold and a reviewer tick provide traceability, not calibration. Verify the new consistent-snapshot refactor with the full suite and appropriate concurrency tests.
3. **OCR:** coverage metadata must be inspected to notice skipped pages. A timeout still fails extraction without partial coverage, and the separate React image workflow has different behavior. Assess whether scanned content is skipped on mixed pages that already contain the target native fields.
4. **Inheritance:** an old closed same-day confirmation flag can suppress later patterns, and confirmation dates can be derived from a later unrelated statement. The family-tree proof currently checks a count, which cannot establish that the same individuals are present. Identity tiers remain staff assertions.
5. **Security:** hosted rate limiting trusts forwarded IP headers without an explicit trusted-proxy check and is process-local. Privileged MFA depends on Firebase settings. Professional links are bearer tokens. The Cloud Tasks route uses a shared secret rather than verified OIDC identity. Manual call reconciliation records a staff assertion without a provider reference.
6. **AI and usability:** missing-heir free text still relies on names being removed before a live model call. Planner explanations are not fact-grounded. The case list can silently stop at 500, and the overview can mark contacts complete when only some outreach exists. The prepared graphical demo needs browser, keyboard, Kannada and printed-packet rehearsal.

After addressing feasible findings, ask the ten review roles to reassess against current code and evidence. Record actual scores and gaps rather than forcing the target. The owner specifically wants continued iterations until every score is at least 9.

## Next instruction from the project owner

> Fix the remaining issues, especially Cloud Tasks and live-call recovery, valuation credibility, OCR and the graphical demo. Then have all 10 agents review again and keep improving until every score is at least 9.

The owner cannot conduct field visits or collect field evidence. Use available remote research, public records, synthetic scenarios and automated testing where appropriate. State the provenance and limitations of evidence, and do not represent synthetic results as field validation. Scores should reflect the reviewers' actual assessments and supporting evidence.

## Project and problem

LiRA means Locate, Inform, Record and Alert. It helps farming households prepare land-record cases for inheritance, sale and borrowing. The supplied problem statement is `C:\Users\aimne\Documents\hac\my ps.pdf`. It describes unclear ownership, mutation, inheritance and boundary records, low availability of comparable transactions, and the difficulty of valuing land for collateral. It requires a valuation range with confidence and leaves ownership decisions to revenue authorities and courts.

The strongest existing workflow is a staff-assisted Karnataka inheritance case. The application records a family, raises missing-heir questions, tracks outreach and objections, compares records, and prepares reviewed material. The React staff app and Fastify API also contain sale, survey, price and lender workflows. Kannada and English are used in the interface, and outreach scripts cover additional languages.

The linked repository is https://github.com/likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA. At handoff, GitHub `main` and `feat/v2-heir-centric` both point to commit `c4fb60dd63aeb8c12e34e04a0d1ce475baddbd0d`. The local checked-out branch is `feat/v2-heir-centric`. This handoff is a new local file and has not been pushed.

## Starting point before the interrupted round

- The web desk's stored outreach queue uses recoverable leases, token-checked completion, pagination, and transactional scheduling for supported state changes. Regression tests cover several crash, replacement and rollback cases.
- The desk valuation abstains if fewer than five usable comparable sales are available, sales are too scattered, or stored area inputs are inconsistent. Displayed ranges have low confidence. The desk no longer reports a numerical confidence score or model-derived loan ceiling.
- The repeatable fictional CLI demo runs with `npm run demo:heirs`. It checks an unreached heir, two-person review, differing recorded extents and valuation abstention. It uses fake providers and a stub printer.
- The last full `npm test` run passed 158 tests. Backend and frontend type checks and lint passed. These results were reported before creation of this file. Emulator integration and end-to-end suites were last run in an earlier review, before the latest queue changes.
- The frontend build previously succeeded with a large-bundle warning. The latest graphical workflow has not been rehearsed in a browser.

## Priority work

### 1. Cloud Tasks and live-call recovery

`apps/api/outreach.ts` stages jobs transactionally when using `StoreTaskQueue` in `apps/api/adapters/tasks.ts`. The live `CloudTasksQueue` in `apps/api/adapters/gcp.ts` still has a gap between committing case changes and enqueuing a task. Design a transactional outbox and recovery process for this path, taking into account existing stored data, retries, concurrent workers and task deduplication.

A call attempt can be recorded as started before the provider accepts the request. A crash or network failure around the provider call can leave acceptance unknown. Design explicit reconciliation for uncertain outcomes and avoid silently losing or duplicating calls. Inspect the Twilio and Bolna adapters and their available provider APIs before deciding how to reconcile. Exercise recoverable failures and concurrent execution with targeted tests. Real-provider behavior remains unverified.

The local queue's two-minute lease can expire while a worker is still running. Review lease renewal or fencing, and verify scheduling behavior under contention and larger job volumes.

### 2. Valuation credibility

Five staff-entered sales do not establish that the transactions are genuine, nearby, comparable in land characteristics or suitable for a specific parcel. Fixed adjustments and the low-confidence label have not been calibrated against independent appraisals. Inspect `packages/domain/v2/sales.ts`, `packages/domain/v2/land.ts`, `apps/api/upgrades.ts`, the lender view and sealed dossiers. Strengthen evidence provenance, comparability and abstention as justified by verifiable sources, and keep staff, lender, API and printable outputs consistent. Distinguish a guidance rate from a market observation and preserve the source and date of each reading.

The project owner cannot perform field validation. Use documented public evidence or remote expert review where accessible, clearly identify what was verified, and retain an explicit uncertainty where independent calibration is unavailable.

### 3. OCR and document coverage

Review `packages/evidence/importer.ts`, `packages/evidence/process.ts`, `apps/api/workers.ts` and the document screens. The previous review found that bounded OCR and candidate limits can leave later scanned pages unread without an adequately visible indication. Verify the exact current limits, report which pages were processed, surface incomplete or failed extraction, and add fixtures that exercise later scanned pages and mixed text/image PDFs. Preserve source-page references and human review.

### 4. Graphical demo

The CLI walkthrough exists, while the staff-app demo starts with an empty case list and requires several role changes. Make one repeatable graphical journey that demonstrates the problem statement end to end using fictional data. Cover an incomplete heir list or unreached heir, a land-record discrepancy, the next action and a valuation abstention or supported range. Rehearse the actual UI and check Kannada and English screens, role changes, status feedback, and any printed outputs. Keep simulated provider activity clearly identifiable. The current instructions are in `docs/DEMO.md`.

## Other known findings

- A closed same-day confirmation flag may suppress a later, distinct pattern. Check how the flag is scoped and how statement timestamps are selected.
- Staff-selected identity tiers do not independently establish who answered a phone. Professional links authenticate possession of a link rather than professional identity.
- Hosted rate limiting relies on forwarded IP headers and process-local counters. Review the actual trusted proxy configuration before changing it. Privileged MFA depends on Firebase configuration.
- The case list can silently stop after 500 records, and the overview can mark contacts complete when only some outreach exists. Guest reply retries can create duplicates after a lost response.
- AI planner explanations have limited grounding and the missing-heir evaluation uses a small builder-written synthetic set. AI cache invalidation relies on changing the configured knowledge-base version when prompts change under the same agent ID.
- Legal and regional guidance, translations, lender acceptance and practical use have not been independently validated. Older local documents may describe earlier commits or behavior. Check implementation before relying on them.

## Independent review roles and latest scores

The previous round used ten independent AI review roles. Their scores are subjective assessments of the available evidence, not professional certifications. Latest scores were product 7, inheritance and outreach 7, valuation 6, lending 6, engineering reliability 6, security and privacy 6, AI 6, land records and survey 5, usability 6.5 and hackathon demo 7 out of 10. The average was 6.25. Reassess each area after changes and give concrete evidence for the score and any remaining issues.

## Architecture and entry points

- `apps/api` contains Fastify routes, case workflows, outreach, AI, privacy, payments and integrations.
- `apps/api/adapters/tasks.ts` contains the stored desk queue. `apps/api/adapters/gcp.ts` contains Cloud Tasks and other Google Cloud adapters. `apps/desk-web/server.ts` drives the web desk.
- `packages/domain` contains deterministic business logic. `packages/evidence` handles extraction and OCR. `packages/reporting` generates packets. `packages/firebase` provides storage adapters.
- `frontend/src` contains the React staff and public interfaces. `apps/desk-cli/heirStory.ts` contains the repeatable CLI demo.
- `tests/task-queue.test.ts`, `tests/upgrades.test.ts`, `tests/v2.api.test.ts`, `tests/integration.test.ts` and `tests/e2e.test.ts` are useful starting points for regression coverage.

From the repository root, useful commands are `npm test`, `npm run typecheck`, `npm --prefix frontend run typecheck`, `npm run lint`, `npm run build`, `npm --prefix frontend run build`, `npm run demo:heirs`, `npm run test:rules`, `npm run test:integration` and `npm run test:e2e`. Run emulator suites one at a time. See `README.md` and `docs/DEMO.md` for setup.

The local checkout contains pre-existing untracked project notes, including `COMPLETE_AS_BUILT_PRD.md`, `WHAT_I_BUILT.md` and several files under `docs/`. Preserve them. Some are dated or describe previous implementation states.
