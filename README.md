# LiRA — Locate, Inform, Record, Alert

LiRA helps prepare a land-record case by connecting reported family relationships, parcel details, document discrepancies and evidence history. Its synthetic hackathon demo shows how an evidence change affects earlier plans and packets.

## Hackathon demonstration

Start with [the judge guide and pitch](docs/HACKATHON.md). Use [the setup instructions](docs/HACKATHON_SETUP.md) to reproduce the demo, and [the domain deployment guide](docs/DOMAIN_DEPLOYMENT.md) for `lirabharat.xyz`.

The ten new product features, their demo screens, tests and evidence limits are mapped in [the ten-feature audit](docs/TEN_FEATURES_AUDIT.md). For a browser check without recording video, run `npx tsx scripts/verify-case-browser.ts` after building the frontend.
The later founder review additions, including intervention priorities, expense deferral, valuation range and renewal analysis, are mapped in [the founder improvement status](docs/FOUNDER_TEN_STATUS.md).
For the latest local security, frontend/backend and call-webhook checks, see the [14 December readiness audit](docs/SECURITY_AND_READINESS_AUDIT_2026-12-14.md). Run `npm run check:public-webhook` before any live call.

```powershell
npm ci
npm --prefix frontend ci
npm --prefix frontend run build
npm run demo:hackathon
```

This command creates a fictional case in memory, rehearses the browser flow, asserts the results and records `artifacts/hackathon/lira-demo.webm`. It needs local Chrome, Edge or Playwright Chromium and Playwright's video encoder. No account or live API key is needed. The process closes after the rehearsal. Run `npm run desk:web` for an interactive emulator desk.

The recorded journey covers a reported family, conflicting extents, a hypothetical missing heir, saved evidence history, changed-evidence alerts and practice-draft restoration. Automated tests separately verify issued-packet and approval invalidation. The recording excludes live outreach.

The application is a prototype. It does not establish title or legal shares, verify government data automatically or guarantee a price or loan. The scenario model uses recorded facts. See [implemented capabilities and remaining gaps](docs/IMPLEMENTATION_STATUS.md).

## Original inheritance workflow

When a land owner dies, one relative usually applies to move the record. The others, often daughters, may never hear of it.
LiRA prepares that file so that **silence is never taken as yes**:

- **Locate.** Identifies possible heirs for review and flags relatives mentioned but absent from the reported list.
- **Inform.** Reaches each heir privately, in five languages. A "yes" must be proven and can be taken back.
- **Record.** Keeps unresolved cases incomplete and states that status on preparation packets.
- **Alert.** Holds the file on an objection, and gives the objector a letter to hand in at the Tahsildar office.

The repository also contains a separate inheritance notification workflow. Its live-provider configuration and readiness are independent of the hackathon rehearsal.

## Try it

- Front page: **Hear the call** and **See it find a missing heir** need no sign-in.
- Staff desk: `npm run desk:web` (practice data), steps in [docs/DEMO.md](docs/DEMO.md). Online: [docs/DEPLOY.md](docs/DEPLOY.md).

## How much the AI adds

Made-up sentences that mention a relative who is not on the family list (`scripts/eval-missing-heir.ts`, one run, written by the builder):

| Set | Word rules found | Rules and AI found | False alarms |
|---|---|---|---|
| English, practice | 3 of 7 | 6 of 7 | 0 |
| English, fresh | 2 of 6 | 5 of 6 | 0 |
| Kannada | 1 of 5 | 5 of 5 | 0 |

Real speech will be harder. The AI only raises a doubt; the server decides who is listed and a person closes it.

## Engineering notes

Staff web app (source in `frontend`): run `npm run desk:web` and follow [docs/DEMO.md](docs/DEMO.md).

To put it online with your own Firebase project and Lyzr agents (fictional data only), follow [docs/DEPLOY.md](docs/DEPLOY.md).

LOCATE INFORM RECORD AND ALERT provides source-linked land-record preparation in Kannada and English. The Fastify and TypeScript backend covers inheritance, sale and borrowing enquiries, reviewed evidence, advisory packets, sandbox acknowledgements and dated follow-up. The demo uses Firebase Auth and Firestore emulators with a fictional Karnataka pilot pack.

## Local setup

Install Node.js 24.19.0 with npm 11.17.0, Java 21 or newer, Poppler and Tesseract 5. The repository includes English and Kannada OCR models and the Noto Sans Kannada font with their licenses. Python 3.11 or newer runs the independent quantum experiment.

On Windows, Poppler and Tesseract are available from winget as `oschwartz10612.Poppler` and `UB-Mannheim.TesseractOCR`. LiRA detects those installation locations. Printing uses local Microsoft Edge, Google Chrome or Chromium. Specify `LIRA_CHROMIUM_PATH`, `LIRA_POPPLER_DIR` or `LIRA_TESSERACT_PATH` for other locations. For Playwright's Chromium, run `npx --no-install playwright-core install chromium` after npm setup.

```text
npm ci
npm run demo:all
npm run demo:replay
```

The initial setup downloads dependencies and the Firestore emulator. Subsequent demo runs use loopback and local tools. The emulators use ports 8080 and 9099, and the API uses 4312. The demo seeds 30 cases, imports a synthetic PDF, preserves an inheritance discrepancy, prints three A4 packets, verifies a dated update and invokes a separate mock receiver. It writes the PDFs and recorded reference to `artifacts/demo/` and exports the fictional emulator state for replay.

To develop or try the CLI interactively, copy `.env.example` to `.env`. Seed an emulator snapshot and start the emulator in one terminal and the API in another.

```text
npm run demo:seed
npx --no-install firebase emulators:start --only auth,firestore --project demo-lira --import artifacts/seed-state
npm run dev
```

In a third terminal:

```text
npm run desk -- --demo case synthetic-01
npm run desk -- --demo explain synthetic-01 kn
npm run desk -- --demo request GET /v1/orgs/lira-demo/cases/synthetic-02/checklist
npm run desk -- offline-help kn
npm run desk -- inspect local-sample.pdf application/pdf
npm run desk -- --demo import synthetic-01 local-sample.pdf application/pdf source-metadata.json
npm run mock-office -- --once --demo
```

`desk request POST|PATCH /v1/... BODY_JSON VERSION` performs case mutations with the same API controls. Select the demo reviewer with `LIRA_DEMO_SEAT=reviewer`. Use `desk --demo packet CASE PACKET OUTPUT` for authorized printing and `desk --demo replay CASE ACTION` to read a historical sandbox acknowledgement in its emulator state. The CLI uses the seeded fake seats only when explicitly invoked in demo mode.

## Tech4Bharat judging demo

Use `npm run demo:all` to show the India directory, an inheritance discrepancy in synthetic documents, the bounded agent replan and independent approval. The same run makes the sale and borrowing branches, a Kannada PDF and the separate mock-office acknowledgement available for the judges. Run `npm run demo:replay` to restore the exported emulator snapshot and check that the recorded reminder, verified source update and sandbox acknowledgement survive the restart.

A one-off Lyzr exercise is available for the fictional record comparison after a Studio agent and credit use are approved. See [Judging run and Lyzr setup](docs/runbook.md#judging-run-and-optional-lyzr). The default demo uses zero Lyzr calls.

## India-wide source directory

The public directory covers 28 states and eight union territories. It links to official government directories, published registration and records sources where available, and an independent legal-aid route. Each entry identifies its sources, the catalog version and coverage. The nationwide directory is a public reference service. The fictional Karnataka case workflow remains the demonstration for case processing.

```text
GET /v1/public/jurisdictions
GET /v1/public/jurisdictions/KA
npm run desk -- jurisdictions NL
```

The directory works from its bundled snapshot without Firebase access or an authenticated seat. The source review date records collection from government publications. Individual portals can change availability, so use the government directory as a fallback.

## Evidence inventory and land-law references

Assigned staff can reopen the source inventory with `GET /v1/orgs/{orgId}/cases/{caseId}/sources`. Pass `?revision=2` to read the evidence attached to an older snapshot. The inventory shows source metadata and reviewer dispositions with field locations. Its freshness label follows the case's current pack policy. The findings endpoint shows the original values involved in a conflict. The local demo imports both a synthetic RTC PDF and a synthetic mutation JPEG through the real upload and review workflow.

### Case guidance in Kannada and English

Assigned staff can read `GET /v1/orgs/{orgId}/cases/{caseId}/checklist?locale=kn` or `/explanation?locale=en` under the same case path. Both return `guidance.actions` with the item, reason, desk, question, and available source and page references. The first action is the suggested next question. An inheritance case preserves the recorded holder and the declared relationship as separate entries. For a sale mismatch, the action retains the exact readings and page pointers.

Borrowing readiness describes the enquiry. Read `borrowingValuation` separately for a stored evidence range, a reasoned abstention, or the status of an evaluation that needs review. The demo shows a ₹14.7–16.8 lakh fictional range with low confidence and a thin-sample abstention with a question to take to a qualified appraiser. The emulator demo writes sample responses to `artifacts/demo/inform.json`.

Assigned staff can reopen `GET /v1/orgs/{orgId}/cases/{caseId}/records` for proposal revisions, decisions, issued packet status and stored sandbox outcomes. Use `limit` and the returned `cursor` to page through the history. A stale revision or expired valuation evidence requires another review before a packet can be released. See the [real-world case studies](docs/case-studies.md).

### Reviewed packets and receipts

Reviewers can send `reason` with `approve` and the proposal `digest` to `POST /v1/orgs/{orgId}/cases/{caseId}/proposals/{proposalId}/decision`. An approval accepts `SCOPE_REVIEWED` or `EVIDENCE_REVIEWED`. A rejection accepts `REVIEW_DECLINED`, `EVIDENCE_INCOMPLETE`, or `OUTSIDE_SCOPE`. Omitting the reason uses the default for that decision. Historical decisions stored before reason codes were added show a null reason.

The history returns the decision reason, reviewed proposal digest, and issued packet hash to authorized staff. A current packet ID resolves to the stored advisory snapshot and its A4 PDF. The PDF presents one prioritized question and the matching desk, visible evidence and unresolved items, and the independent help route. The applicant packet filters restricted sources and their readings. The local receipt is a separate object. The demo writes `artifacts/demo/record.json` alongside the three PDFs.

Use `npm run test:record -- final` to rerun the 28 Record simulations. It uses synthetic staff and cases and renders the three A4 examples with local Chromium. The per-case grade report is written to `artifacts/benchmark/record-final.json`.

### Case follow-up

Assigned staff can read `GET /v1/orgs/{orgId}/cases/{caseId}/timeline` or `/alerts`. Both return a `followUp` summary independent of the paginated event list.

- `nextReminder` selects the earliest scheduled internal reminder. Its `due` flag updates when the case is read.
- `latestVerifiedSource` selects the most recently reviewed verified source update. The displayed source date, check timestamp and evidence label are preserved separately.
- `latestSandboxHandoff` selects the latest handoff for that case. The acknowledgement appears after its receipt is recorded by the mock office. The handoff and receipt both carry sandbox types.

The demo writes the queued and acknowledged summaries to `artifacts/demo/alert.json`. Follow-up is available through assigned case reads and uses the same synthetic scope in the emulator.

Run `npm run test:alert -- final` to repeat the 30 fixed Alert simulations. Each scenario’s expected result, actual result and grade is saved in `artifacts/benchmark/alert-final.json`.

`GET /v1/public/land-law/TS?goal=inherit&q=succession` returns selected official legal references, section identifiers, plain-English notes and questions to take to a relevant professional or office. Other goal values are `sell`, `borrow` and `keep`. The curated catalog covers central provisions, Andhra Pradesh (`AP`), Karnataka (`KA`), Kerala (`KL`), Tamil Nadu (`TN`), Telangana (`TS`) and Puducherry (`PY`). Use `IN` for the central catalog. If the catalog has no entries for a combination, it returns `NO_COVERAGE_FOR_GOAL`.

The review date records the source check. A full 2020–2026 timeline requires the principal Acts, amendments, commencement and saving provisions, state rules, notifications and relevant court decisions for each selected territory. The reference catalog does not determine ownership, transaction eligibility or which legal text governs an individual case.

The `sourceDirectory` names the configured government publications and service sites. `corpus.sources` reports collection status and indexed page counts. Add `q` to retrieve up to ten page links from the local corpus for the selected jurisdiction. Double quotes in `q` require the terms inside the quotes to occur together in a corpus match after normalization. A search can return zero corpus matches. Scan results carry `OCR_NEEDS_REVIEW` or `OCR_PARTIAL_NEEDS_REVIEW` and should be checked against the original. Historical publications have their own source kind. The demo uses keyword retrieval and curated legal notes.

Run the collector from the backend directory with Python 3.10+ and Poppler on PATH. Supply `--pdftotext` if Poppler is installed elsewhere. The optional `--ocr` takes the path to Tesseract and reads text from short scanned English PDFs. Use `--state TS` to refresh only Telangana. The collector saves a manifest with source URLs, per-source status, hashes and extraction counts under `artifacts/south-india-corpus`. Start the backend from the same directory to use that index.

```powershell
python scripts/collect-south-india.py
python scripts/collect-south-india.py --state TS --query "will succession"
```

Run `npm run test:official-sources -- final` against the collected corpus from the backend directory. The benchmark submits 156 checks to the real Fastify route and writes the expected result, actual result and grade for each check to `artifacts/benchmark/official-sources-final.json`. See [the benchmark results](docs/test-report.md#official-government-source-benchmark).

OCR uses local Poppler PDF text extraction and official [Tesseract](https://github.com/tesseract-ocr/tesseract) [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) Kannada and English models. It attempts bounded OCR when native PDF text lacks the critical parcel or extent candidate. OCR line references identify the extraction method. The reviewer checks each candidate against the document.

## Verification

```text
npm run lint
npm run typecheck
npm run test
npm run test:locate-inform -- final
npm run test:rules
npm run test:integration
npm run test:e2e
npm run build
npm run openapi:generate
npm run lab:test
npm run lab -- --out artifacts/lab/cpu.json
```

Run emulator commands one at a time. See [Verification report](docs/test-report.md) for acceptance IDs and [Operations and data policy](docs/runbook.md) for profiles, custody and retention.

## Repository layout

| Path | Purpose |
| --- | --- |
| `apps/api` | Fastify routes, profile gates, case transactions, approvals and jobs |
| `apps/desk-cli`, `apps/mock-office` | Staff commands and independently authenticated sandbox receiver |
| `packages/contracts` | Shared models, validation and [OpenAPI](packages/contracts/openapi.json) |
| `packages/domain` | Exact comparisons, checklists, valuation, explanation and ports |
| `packages/firebase` | Auth verification and Firestore adapter |
| `packages/evidence`, `packages/reporting` | Transient local parsing, OCR and A4 printing |
| `fixtures`, `packs` | Fictional cases, source corpus and demo policy |
| `experiments/quantum` | Independent CPU solver and optional Aer, QpiAI and IBM adapters |
| `tests`, `.github/workflows` | Backend verification |
| `firebase.json`, `firestore.rules`, `firestore.indexes.json` | Emulator settings, deny-by-default client access and indexes |

