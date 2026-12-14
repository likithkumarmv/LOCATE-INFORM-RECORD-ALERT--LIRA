# LiRA implementation and verification

Updated 13 December 2026. This record distinguishes connected features from initial domain helpers.

| Work | Current evidence | Remaining work |
|---|---|---|
| Evidence dependencies | Saved baselines and history, read-time alerts, issued packet retrieval and approval-use guards, dossier verification detects changed evidence | Guest replies and fine-grained dependencies |
| Digital twin | Parcel, family and document model with snapshot history | Historical ownership events, subdivisions and complete evidence relationships |
| Multiple scenarios | Combined hypothetical changes supported by API, optional charge change in UI | Broader scenarios and numerical consequences |
| Resolution planner | Parallel review tasks with dependent final independent review | Alternative resolution paths and richer prerequisites |
| OCR benchmark | 400 generated images processed with local Tesseract English and Kannada models | Handwritten examples, actual document accuracy and application OCR integration |
| Browser verification | Landing page, mobile width, authenticated case scenario comparison, baseline recording and draft restoration | Full accessibility audit |
| Valuation validation | Error, interval coverage and split-conformal residual helper with separate synthetic evaluation tests | Representative held-out transactions and empirical calibration |
| Entity matching | Conservative structured parcel matcher preserves identifier punctuation | Multidocument matching workflow and signature verification |
| Geometry | Closed polygon area and synthetic rectangle overlap helpers with tests | General polygon intersection, subdivision and actual mapping workflow |
| Legal traceability | Existing sourced jurisdiction guidance | Event-date rule versions and independent professional validation |
| Reliability | Restart, backup and task tests, 100 concurrent synthetic HTTP reads with 681 ms p95 on local MemoryStore | Sustained production load and monitoring |
| Offline operation | Static application shell reloads offline in browser, explicit practice-draft save and restore in this tab | Offline authenticated records and production draft storage |

## OCR observations

The benchmark generated 50 images per category. Exact field recall was 100% for English, mixed text, blur, rotation, low contrast and tables. Kannada recall was 90%. Damaged-image recall was 0%. No process failed, but successful OCR execution does not establish correct recognition. Damage obscured characters and requires recapture or human review.

Full extracted text, expected labels and timings are in `artifacts/ocr-400/report.json`. These are synthetic printed examples with limited layouts and fonts. They do not establish performance on real land records. The benchmark uses a local OCR engine independently of the Gemini image-reading route.

The public Kannada language model was downloaded from https://github.com/tesseract-ocr/tessdata_fast. The downloaded models remain in ignored local artifacts. No private land records were obtained.

## Repeatable checks

Run `npm run benchmark:ocr-400` after placing English and Kannada Tesseract models in `artifacts/ocr-models`. Run `node scripts/verify-browser.mjs` after building the frontend. The browser check saves `artifacts/browser/mobile.png` and currently exercises the landing page only.

Evidence snapshots are user-recorded baselines. Their alerts flag previous planning conclusions for review. Recording a fresh baseline preserves historical snapshots but does not establish legal verification or reapprove an issued artifact.

## Artifact invalidation

New proposals bind to a fingerprint of case material, profile, spatial, filing, price, family records, documents, people, holds, flags and freezes. Approval decisions and use validate that binding. Packet retrieval and PDF regeneration refuse changed evidence. Records mark affected entries historical and packets as requiring review. Previously issued dossiers retain their original seal while online verification reports changed evidence. Existing artifacts without an evidence binding require new review. The UI baseline cannot reset these artifact bindings. A previously downloaded PDF remains on its holder's device.

## Current verification

The hackathon release run subsequently passed all 179 main tests. See [HACKATHON_RELEASE.md](HACKATHON_RELEASE.md) for the final browser rehearsal, backup video and release results.

The main suite passed 175 tests before the two new invalidation regression cases were added. Both regression cases passed separately. Six geometry, calibration and scenario validation tests pass. The Firestore/Auth integration suite passed all nine checks after preserving the existing revision-stale error precedence. Backend type checking and frontend production build pass. Browser checks use the actual synthetic desk server and the built frontend. The offline shell caches static files only and excludes authenticated API responses.

All seven end-to-end tests also passed, including issued packets, scanned PDF processing and response-loss/restart recovery. New browser scripts are `scripts/verify-case-browser.ts` and `scripts/verify-browser.mjs`. The local burst uses 100 concurrent reads against one synthetic case with MemoryStore. Practice drafts are explicitly saved in sessionStorage and are available only in practice mode. They are not a production persistence mechanism.
