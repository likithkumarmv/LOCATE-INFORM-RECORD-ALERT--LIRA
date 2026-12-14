# LiRA Complete As-Built PRD and Implementation Audit

Audit date **10 December 2026 (India)**. Implementation baseline **`62b5305482cd26c9ba9c83713a9c75b8205feadd`**, local and GitHub `main`. This audit describes the backend at that commit. Section M maps the design to the implementation. Section P counts those requirements and states the release verdict. [Source commit](https://github.com/likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA/commit/62b5305482cd26c9ba9c83713a9c75b8205feadd)

**Navigation** [Architecture](#c-system-architecture) · [API reference](#e-complete-api-documentation) · [Firestore](#f-database-architecture) · [Security](#i-security-privacy-and-compliance) · [Testing](#k-testing-and-quality-assurance) · [Requirements](#m-original-prd-vs-current-implementation) · [Completion](#p-project-completion-report) · [Roadmap](#q-future-development-roadmap)

## A. Product overview

**Locate, Inform, Record and Alert** helps a farming household prepare an inheritance, sale or collateral enquiry when paper and portal records disagree. The problem statement, Tech4Bharat Track 1 Problem 1.2, concerns fragmented ownership, mutation, survey and valuation evidence. LiRA's distinction is a chain from each original reading and page to a dated Kannada or English question, a human decision and a separately identified outcome. A competent office or court decides legal status. A lender decides collateral and credit. The app preserves disagreements and can abstain from valuation.

The initial user is a desk operator working with a resident, including someone without a phone. A reviewer verifies fields and independently authorizes a packet or sandbox question. Administrators govern seats and retention. Separate policy publishers and reviewers maintain procedure. A potential co-heir can obtain generic walk-in directions independently. A mock-office seat rehearses a recipient's acknowledgement. The intended buyers are desks or sponsors, a hypothesis without observed purchases.

**Current release** is a backend and CLI fictional demo with three journeys, real local document processing and print, emulated Firebase authority, a sandbox receiver, and public read-only discovery across all 36 state and union territory entries. The case workflow uses a fictional Karnataka pack. The South India corpus indexes a dated subset of official texts. Statewide or nationwide transaction coverage, a resident client, an authorized desk, a custom domain and a production launch have no verification evidence. GitHub CI is red at the E2E step. [README](README.md) · [Runbook](docs/runbook.md)

### Evidence and source boundaries

| Source | Use in audit |
| --- | --- |
| Parent-folder `LiRA_AI_Backend_Build_PRD.md` | Backend assignment, L01–G03 features, runtime profiles, exact API expectations, T01–T23 and V01–V04. |
| Parent-folder `LiRA_Backend_PRD.docx` | Regulatory boundaries, roles, transitions, persistence, DTOs, acceptance and operational constraints. Extracted text and table cells. |
| Parent-folder `LiRA_Complete_Project_PRD.docx` | Product journeys, future client, research, pilot and commercial outcome targets. Extracted text and table cells. |
| Parent-folder `LiRA_PRD_Interactive_Flowchart.html` and ZIP | Companion project PRD visualization. ZIP contains the same-named HTML. The graph includes requirement IDs and illustrative simulators. These are design evidence and leave the backend/API test results independent. |
| Supplied `my ps.pdf` | Problem setting, official authority boundary and valuation intent. |
| Visible chat requests | Backend-first days 1–4, public India discovery, official South India research, OCR, simulation iteration, comparisons, GitHub publication. |
| Source, contract, fixtures, retained verification and GitHub run | Implementation facts and release evidence. |

The standalone PRDs and problem PDF are outside this checkout. There is one visible Git commit. Unavailable conversation turns, unretained intermediate versions, unrecorded removals and undocumented approvals cannot be reconstructed. The audit used exact local examples and saved results with their limitations. It discloses present configuration names only. Public legal statements here describe product boundaries and retrieved reference material. They do not adjudicate a case or attest to statutory compliance.

## B. Complete feature documentation

| Feature | Input, processing and output | Evidence and current limit |
| --- | --- | --- |
| Intake and journey selection | `Cases.create/patch` accepts goal, locality, locale, purpose, consent version and optional lender code. Assigns staff, resolves a versioned pack and writes a baseline revision. Missing, expired or unsupported locality policy yields questions-only output. | Three fixture journeys. Public India directory is separate from case coverage. [Cases](apps/api/cases.ts) · [Karnataka](packs/karnataka.ts) |
| Case allocation and lifecycle | Assigned staff can read case summary and history. Guarded assignment, material edits, closure and withdrawal update versions and audit. Withdrawal clears assignment. | Emulator permissions and restart evidence. Resident ownership/delegation and public registration are absent. [Core](apps/api/core.ts) · [Cases](apps/api/cases.ts) |
| File and manual evidence | Desk local multipart, server-owned fixture ID or manual attestation. Raw input is checked by size, signature and metadata. Desk worker returns typed field candidates or needs-source. Manual reference includes issuer, document date and known page count. | Real Poppler and Tesseract on controlled data, blank-image and malformed/unsupported tests. Hosted raw rejected before parse. Persistent raw file/viewer and physical custody require a host/client. [Worker](apps/api/workers.ts) · [Extractor](packages/evidence/importer.ts) |
| Provenance and human review | Page index, optional crop/field, exact original string and source ID form the pointer. Reviewer records confirmed, rejected, declared or unresolved. Exact comparison flags conflicts and preserves both originals; area conversion uses rational arithmetic with safe abstention. | 42/2 versus 42/2A and mixed-unit tests. Extraction is candidate generation. Government truth and inaccurate human attestations sit outside automated proof. [Exact](packages/domain/exact.ts) · [Policy](packages/domain/policy.ts) |
| Inheritance | Checklist keeps recorded holder distinct from declared relationship, checks source coverage, and asks the revenue office about the evidence gap. Reviewed disagreement can route to an evidence or specialist question. | Kannada and English fixture rehearsal. Live succession procedure, real family verification and field outcomes remain open. [Guidance](packages/domain/guidance.ts) |
| Sale | Compare parcel, extent and relevant deed, encumbrance and survey evidence. Keep unavailable, contradictory and unresolved items visible. Direct to survey or office follow-up. | Distinct fixture path. No deed transaction, map/GPS UI, title or encumbrance certificate. [Guidance](packages/domain/guidance.ts) |
| Borrow | Use lender data only when a relevant current pack supplies it; otherwise show generic enquiry. Keep value indication and evidence/charge checks separate from lender decision. | Fixture pack and typed fallback. Named lender integration and completed real sales data are unavailable. [Policy](packages/domain/policy.ts) · [Valuation](packages/domain/valuation.ts) |
| Guidance and accessibility | Structured bilingual checklist/readback supplies item, issue, provenance and one next question; provides repeat/pause and assisted/no-phone affordances. CLI and printable packet expose the data. | Automated Kannada string/font tests. Reviewed native comprehension, static audio, voice controls, front-end interaction, accessible offline UI and observed privacy of assistance remain open. [Explain](packages/domain/explain.ts) · [Story](apps/desk-cli/story.ts) |
| Public independent help | Same generic dated contact and alternate for an environment. Anonymous case-invariant endpoint. No attendee, referral trail or linkage. Stale data gets neutral fallback. | Invariance tested. Fictional contact in demo. A verified physical route and independent confidentiality require host review. [App](apps/api/app.ts) |
| Public India directory and legal corpus | Static official-source directory across 28 states and eight union territories. Goal/jurisdiction legal reference lookup covers IN, AP, KA, KL, TN, TS and PY. Text retrieval ranks locally collected official-source sections by terms and phrases and returns citation/provenance. | 34 catalog URLs, 13 indexed, 52 sections and 21 without indexed segments in the measured snapshot. Results include gaps, no live parcel lookup. No model training, exhaustive legal census or 2020–26 completeness. No legal or lender entitlement output. [Directory](packs/india-directory.ts) · [Legal references](packs/india-land-law.ts) · [Corpus](packs/south-india-corpus.ts) |
| Versioned policy and support | Separate publisher stages a typed version; reviewer publishes matching digest with dates, source, scope and optional lender, routes, evidence and fee. Case pins version. | Admin path and fixtures exercised. A valid typed pack does not establish government approval. Live packs and official fee schedules still need review. [Ops](apps/api/ops.ts) |
| Valuation | Reviewer scopes admissible completed-sales comparables and verified subject extent. Algorithm checks locality, land type, recency, transaction groups, duplication, related-party flag, sale status, evidence quality and dispersion. Five to nine valid sales use min–max, ten or more P10/P90. Exact INR minor units and bounded confidence. | Fixture V01 ₹14.7–16.8 lakh LOW, V02 thin, V03 subject conflict, V04 invalid or dispersed with no bounds. Numeric live gate always blocks authorized-desk output. No cadastral or appraisal accuracy claim. [Valuation](packages/domain/valuation.ts) |
| Agent trace | Staff request a deterministic bounded plan. Results show goal, typed references, pack check, question and at most one replan. Optional fixture-only provider recommendation is advisory. | Fallback, malformed, quota and cap tests. Port cannot approve, transmit or edit evidence. Section G. |
| Proposal and decision | Operator proposes exact action, audience, coded question and expiry. Reviewer independently records approve or decline for the digest. Current access, material revision, policy, release switches and scope checked at use. | Role/assignment/expiry and historical review evidence. Negative outcome retained with coded reason. [Effects](apps/api/effects.ts) |
| Historical record and A4 issue | Read paged decisions and issued snapshots. Applicant and staff projections differ by audience. Print uses local Chromium, bundled Kannada font and no remote asset dependency. Advisory snapshot hash and local receipt binding rechecked before viewing and after rendering. | 28 simulation cases. Drift and in-render mutation are rejected. Local packet is a preparation artifact. Physical print and assistive tech remain field gates. [Effects](apps/api/effects.ts) · [Print](packages/reporting/print.ts) |
| Sandbox handoff and reconciliation | Human-approved coded question becomes one durable task under the approval ID. Independent receiver pulls minimal projection and acknowledges once. Caller reads status and retries the same key after ambiguous outcome. Reads recheck eligibility and receipt integrity. | Lost response and restart rehearsed. Invalid/missing receipt yields `UNKNOWN_RESULT`. Independent role uses same LiRA store through API. External filing is absent. [Mock-office](apps/mock-office/main.ts) |
| Source update and Alert | Operator stages a supplied notice, request or status by source ID. Reviewer records distinct verification and optional timezone; original date text is preserved. Summaries query earliest scheduled reminder, latest verified source and sandbox action independently of page size. | 30 simulations and emulator restart evidence. Reviewer workflow represents provenance; no portal polling, authoritative push, inferred deadline or delivery channel. [Cases](apps/api/cases.ts) |
| Retention, backup and restore | Authorized closure/withdrawal, hold, dry-run, version-gated resumable deletion, minimal tombstone, audit retention and authenticated encryption capsule export. Restore updates a narrow set of metadata on an existing closed case. | Emulator rehearsal. No full-system disaster recovery, automated purge schedule, off-site restore, legal hold procedure or valid real data stewardship proven. [Ops](apps/api/ops.ts) |
| Independent scheduling lab | Synthetic constrained queues scored by exact enumeration, QUBO/Ising and optional simulators. Results record objective, equivalence, tie-break and status. | CPU and Aer local runs, adapters gated, real QpiAI and IBM unverified. No dependency from case decisions. [Lab](experiments/quantum/lab.py) |

## C. System architecture

```mermaid
flowchart LR
  A["Resident via desk"] --> D["Desk CLI / future client"]
  H["Anonymous visitor"] --> P["Public directory, help and corpus"]
  R["Reviewer"] --> D
  M["Mock office CLI"] --> S["Fastify /v1"]
  D --> S
  P --> S
  S --> F["Firebase Auth token verification"]
  S --> B["Core / Cases / Effects / Workers / Ops"]
  B --> DB["Firestore Admin or test MemoryStore"]
  B --> W["Local extraction child process"]
  W --> O["Poppler / Sharp / Tesseract"]
  B --> T["Local Chromium A4 printer"]
  B -. "Optional fixed fiction only" .-> AI["Gemini or Lyzr"]
  B --> V["Pure domain policy and valuation"]
  L["Standalone Python quantum lab"] --> Q["Exact CPU / Aer / opt-in providers"]
```

```mermaid
sequenceDiagram
  participant O as Operator
  participant API as Fastify
  participant DB as Firestore
  participant R as Reviewer
  participant M as Mock office
  O->>API: Import and inspect source candidates
  R->>API: Confirm or mark unknown with source pointer
  API->>DB: Store revised material and audit in transaction
  O->>API: Stage coded action with ETag and replay key
  R->>API: Approve exact digest or record rejection
  API->>DB: Persist independent decision
  O->>API: Enqueue by approval ID
  API->>DB: Create at most one task
  M->>API: Pull minimized task and acknowledge
  API->>DB: Atomically persist receipt and acknowledgement
  O->>API: Reconcile action or refresh timeline
```

| Layer | As built |
| --- | --- |
| Runtime | Node 24.19.0, npm 11.17.0, ESM workspaces, TypeScript 5.9.3, tsx 4.21.0, ESLint 9.39.1, Node `node:test`. |
| REST | Fastify 5.12.8, TypeBox 0.34.41, multipart 10.1.9, swagger 9.9.6 and OpenAPI 3.1. JSON over HTTP loopback or planned HTTPS ingress. |
| Authority | Firebase Admin 14.6.0, emulator developer tooling 15.38.1 and Java. Bearer ID token for private REST. Firestore backend native transactions. |
| Evidence | Local process pipes, Poppler CLI, Tesseract 5 English/Kannada fast models, Sharp 0.35.6. |
| Print | Playwright Core 1.65.2 with external Chromium/Edge binary and locally embedded Noto Sans Kannada. |
| Experiment | Python standard-library exact solver. Optional pins are Qiskit 2.6.3, Aer 0.18.4, qpiai-quantum 0.7.5 and qiskit-ibm-runtime 0.52.1 in separate requirements sets. |
| Decisions | Monolith gives one authority boundary and shared transaction path. Pure domain functions permit deterministic replay. Local document and print adapters limit raw file exposure. Public directory/corpus reads have no case dependency. |

## D. Backend internals

`main.ts` loads guarded config, creates Firebase authority, extractor, printer and optional provider, starts Fastify and handles shutdown. `buildApp` composes hooks and routes, attaches schema validation and dispatches service methods. `Core.read` checks the current seat and case in a transaction. `Core.write` pins scope and handles replay after authorization, writes audit and preserves consistency on conflicting versions. `persist` materializes current data and writes immutable revision snapshots. `Cases` manages intake, candidates, reviews, findings, valuation and source events. `Effects` manages approvals, packet projections and sandbox receipt. `Ops` manages memberships, packs, retention and audit. `Workers` owns process-local upload bytes, extraction jobs and planning runs.

**Data flow.** Uploaded bytes → metadata and checksum → bounded local extraction → candidates → authorized review → exact normalized material and findings → dated checklist → approved audience snapshot or narrowly scoped sandbox action. A material edit increments revision, while a workflow edit can increment only version. The case document ETag encodes version. Older revisions remain readable while authorized and retained. The current scope is rechecked whenever an approval or receipt can drive the next action. Transport retries use a canonical request hash and idempotency key. List cursors are HMAC-signed, scoped and expire after 15 minutes.

**Document pipeline.** Unsupported or mismatched media, invalid dimensions or PDF active/encrypted features are rejected. Limits include 10 MiB raw bytes, 15 pages, up to three OCR PDF pages, roughly 20 megapixels per image and a 35-second processing ceiling. Poppler text is preferred where usable. Local sparse-text Tesseract uses `eng+kan` and fixed model data. Parsed parcel and extent strings carry original references. The worker cleans its randomized temporary files, with startup cleanup for abandoned owned directories. Lost transient bytes cannot be replayed after restart; stalled work settles to a needs-source path. [Importer](packages/evidence/importer.ts) · [Child process](packages/evidence/process.ts)

**Policy and accuracy.** Normalize localized digits, separators and accepted units through exact rational arithmetic. Preserve suffixes and unsupported readings. Classify compared evidence using typed fact states and source freshness. Recompute when evidence or effective policy changes, suppress stale numbers and stale effects on retrieval. The valuation dispersion guard compares spread to median and abstains beyond its threshold. Percentile arithmetic and INR formatting do not require a floating-point appraisal. See the fixtures for allowed and rejected readings. [Exact](packages/domain/exact.ts) · [Policy](packages/domain/policy.ts) · [Valuation](packages/domain/valuation.ts)

**Work execution and scaling.** Extraction and optional agent execution are bounded in-process workers. Documents are reduced to structured candidates. No external job broker, recurring worker, scheduled message service, tracing platform or distributed rate limiter is wired. Results are polled. Firestore indexes, bounded pages, per-channel timeline lookups and transaction retries constrain authority reads. Collection purge proceeds in batches and can resume. Process-local raw bytes, transient storage, OCR/Chromium capacity, hot-case transactions and emulator-vs-host variance limit scaling. Route logs carry request ID, method, route tag/status and omit normal raw inputs and auth headers. Local benchmark times do not establish SLOs.

## E. Complete API documentation

The [OpenAPI 3.1 contract](packages/contracts/openapi.json) contains **58 paths and 61 operations**, including one browser preflight and 60 named application operations. Match the method and path below with the exact schema in that file. Shape summaries use **?** for optional properties and show types, required keys and alternatives. Examples are generated contract illustrations with synthetic IDs and clock values. IDs, versions and digests must come from prior successful requests when running the workflow.

Private routes use a Firebase bearer ID token plus live tenant membership. Role legend **O** operator, **R** reviewer, **A** administrator, **P** policy publisher, **PR** policy reviewer and **M** receiver. O/R case access is assigned unless explicitly indicated. Both role and assignment are checked at service entry. Firebase or the injected storage implementation backs private routes except for local work on an authorized payload. Private quota per API process is 240 requests per staff UID and 960 per peer per minute. Health has the 240-per-peer gate. Public discovery endpoints bypass staff/peer counters, subject to actual ingress control. Multipart also has two request slots with bounded worker resources.

Unless the content type is explicitly listed as multipart or PDF, request bodies use application/json and responses are JSON, with 204 an empty response. Cache-Control is no-store. Mutating calls require the exact Idempotency-Key header in their operation schema. An exact replay can return the stored result after current authorization. If-Match uses a quoted ETag such as `"v1"`. For applicable successes the ETag reflects the returned version. No idempotency key is needed for read-only recompute.

| HTTP status | Common error envelope code or category |
| --- | --- |

| 400 | INVALID_REQUEST, INVALID_SOURCE_METADATA, INVALID_SOURCE_PART, INVALID_PRECONDITION, IDEMPOTENCY_KEY_REQUIRED, bad page/cursor |
| 401 | UNAUTHENTICATED for malformed, absent, invalid or revoked Firebase token |
| 403 | CAPABILITY_DENIED, INVALID_INGRESS, ORIGIN_NOT_ALLOWED |
| 404 | NOT_FOUND for absent or hidden scope/target |
| 409 | IDEMPOTENCY_MISMATCH or operation conflict |
| 412 | REVISION_CONFLICT on mismatched case ETag |
| 413 | SOURCE_TOO_LARGE or JSON body limit |
| 415 | UNSUPPORTED_MEDIA, UNSUPPORTED_SOURCE or RAW_UPLOAD_DISABLED |
| 422 | Typed policy, evidence, audience or release block |
| 428 | PRECONDITION_REQUIRED when required If-Match is absent |
| 429 | RATE_LIMIT, DESK_BUSY or WORKER_BUSY, Retry-After 60 |
| 500 | INTERNAL_ERROR |
| 503 | AUTHORITY_UNAVAILABLE or local dependency unavailable |

Illustrative error body. Actual request ID is generated per request.

```json
{"error":{"code":"REVISION_CONFLICT","messageKey":"error.revision_conflict","retryable":false},"requestId":"example-request"}
```

Errors shown per route are the contract's shared status envelope. Some are conditional on access, request mode or downstream execution. The linked handlers and the shared source explain semantic error codes. [HTTP hooks and error normalization](apps/api/app.ts) · [Typed errors](packages/contracts/errors.ts)


### OPTIONS `/{*}`

**OPTIONS**. Matches Origin allowlist and returns empty 204; no case lookup. [app.onRequest](apps/api/app.ts)

**Authorization** Browser preflight only. **Success** 200. **Errors** ingress guards apply.

**Parameters** path * string.

```http
OPTIONS /v1/public/jurisdictions HTTP/1.1
Host: 127.0.0.1:4312
Origin: https://demo.example.invalid
Access-Control-Request-Method: GET
```

Response example is HTTP 204 No Content, with CORS headers when an allowed Origin was supplied.

### GET `/v1/health/live`

**Liveness**. Returns constant process status and API version. [app.health](apps/api/app.ts#L210)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

```http
GET /v1/health/live HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{status: "UP" / "READY", version: "1.0.0"}`.

```json
{"status":"UP","version":"1.0.0"}
```

### GET `/v1/health/ready`

**Authority readiness**. Coalesces store readiness probe and bounds wait to two seconds. [app.health](apps/api/app.ts#L210)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

```http
GET /v1/health/ready HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{status: "UP" / "READY", version: "1.0.0"}`.

```json
{"status":"UP","version":"1.0.0"}
```

### GET `/v1/public/help/{locality}`

**Generic independent walk-in and alternate**. Checks supported locality and returns dated locale contact or stale fallback. [domain.publicHelp](packages/domain/explain.ts#L7)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query locale? "kn" / "en" · path locality string.

```http
GET /v1/public/help/ka-demo?locale=kn HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}`.

```json
{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}}
```

### GET `/v1/public/guidance/{locality}`

**Dated general guidance**. Returns goal-specific question and same generic help. [app.getPublic](apps/api/app.ts#L223)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query locale? "kn" / "en", goal "inherit" / "sell" / "borrow" · path locality string.

```http
GET /v1/public/guidance/ka-demo?locale=kn&goal=inherit HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, goal: "inherit" / "sell" / "borrow", questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", lineText: string (≤500), checkedOn: ISO date}`.

```json
{"help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"goal":"inherit","questionCode":"ASK_REVENUE_REQUIREMENTS","lineText":"2026-12-10T05:30:00Z","checkedOn":"2026-12-10"}
```

### GET `/v1/public/land-law/{jurisdiction}`

**Read selected published land-law references**. Checks jurisdiction and returns categorized legal citations plus snapshot retrieval. [Legal references](packs/india-land-law.ts) · [Corpus search](packs/south-india-corpus.ts)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query goal "inherit" / "sell" / "borrow" / "keep", q? string (≤90) · path jurisdiction string.

```http
GET /v1/public/land-law/KA?goal=inherit&q=mutation HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{jurisdiction: string, goal: "inherit" / "sell" / "borrow" / "keep", sourceCheckedOn: ISO date, coverage: "SELECTED_CENTRAL_AND_KARNATAKA" / "SELECTED_CENTRAL_AND_LOCAL" / "SELECTED_CENTRAL_ONLY" / "NO_COVERAGE_FOR_GOAL", status: "SOURCE_REFERENCE_ONLY", applicability: string (≤500), history: string (≤500), sourceDirectory: [{id: string, kind: string, url: uri}] (0–20 items), corpus: {sources: [{id: string, status: string, indexedSegments: integer (minimum 0)}] (0–20 items), matches: [{id: string, kind: string, sourceUrl: uri, status: string}] (0–10 items)}, items: [{id: string, jurisdiction: "IN" / "KA" / "AP" / "KL" / "TN" / "TS" / "PY", title: string (≤120), court?: string (≤120), authorityType: "LEGISLATION" / "JUDGMENT", sections: [string (≤25)] (0–10 items), sourceUrl: uri, use: string (≤500), check: string (≤500)}] (0–15 items)}`.

```json
{"jurisdiction":"KA","goal":"inherit","sourceCheckedOn":"2026-12-10","coverage":"SELECTED_CENTRAL_AND_KARNATAKA","status":"SOURCE_REFERENCE_ONLY","applicability":"2026-12-10T05:30:00Z","history":"2026-12-10T05:30:00Z","sourceDirectory":[],"corpus":{"sources":[],"matches":[]},"items":[]}
```

### GET `/v1/public/jurisdictions`

**List Indian states and union territories and LiRA service coverage**. Returns dated static directory and environment coverage flags. [packs.jurisdictionDirectory](packs/india-directory.ts#L134)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

```http
GET /v1/public/jurisdictions HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{country: "IN", version: string, sourcesReviewedOn: ISO date, sources: {government: uri, registration: uri, landRecords: uri, legalAid: uri}, jurisdictions: [{code: string, name: string (≤120), kind: "STATE" / "UNION_TERRITORY", publicService: "SOURCE_DIRECTORY", syntheticDeskDemo: boolean}] (0–36 items)}`.

```json
{"country":"IN","version":"2026-demo","sourcesReviewedOn":"2026-12-10","sources":{"government":"https://example.invalid/official-reference","registration":"https://example.invalid/official-reference","landRecords":"https://example.invalid/official-reference","legalAid":"https://example.invalid/official-reference"},"jurisdictions":[]}
```

### GET `/v1/public/jurisdictions/{jurisdiction}`

**Find published government and legal-aid sources**. Returns one jurisdiction and available government links. [packs.directoryEntry](packs/india-directory.ts#L141)

**Authorization** Public. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path jurisdiction string.

```http
GET /v1/public/jurisdictions/KA HTTP/1.1
Host: 127.0.0.1:4312
```

**Response shape** `{country: "IN", version: string, sourcesReviewedOn: ISO date, sources: {government: uri, registration: uri, landRecords: uri, legalAid: uri}, jurisdiction: {code: string, name: string (≤120), kind: "STATE" / "UNION_TERRITORY", publicService: "SOURCE_DIRECTORY", syntheticDeskDemo: boolean, links: [{kind: "GOVERNMENT_DIRECTORY" / "REGISTRATION" / "RECORD_OF_RIGHTS" / "CADASTRAL_MAP" / "LAND_RECORDS_DEPARTMENT" / "LEGAL_AID", url: uri, citedBy: uri, area?: string (≤120)}] (0–10 items)}}`.

```json
{"country":"IN","version":"2026-demo","sourcesReviewedOn":"2026-12-10","sources":{"government":"https://example.invalid/official-reference","registration":"https://example.invalid/official-reference","landRecords":"https://example.invalid/official-reference","legalAid":"https://example.invalid/official-reference"},"jurisdiction":{"code":"KA","name":"2026-12-10T05:30:00Z","kind":"STATE","publicService":"SOURCE_DIRECTORY","syntheticDeskDemo":true,"links":[]}}
```

### GET `/v1/orgs/{orgId}/me`

**Current seat**. Returns current seat and capabilities. [Ops.me](apps/api/ops.ts#L20)

**Authorization** Any active seat. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string.

```http
GET /v1/orgs/demo/me HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{uid: string, role: "OPERATOR" / "REVIEWER" / "ADMIN" / "PACK_PUBLISHER" / "PACK_REVIEWER" / "MOCK_RECEIVER", capabilities: [string] (0–64 items)}`.

```json
{"uid":"example-uid","role":"OPERATOR","capabilities":[]}
```

### GET `/v1/orgs/{orgId}/cases`

**Assigned cases**. Lists only assigned cases through signed pagination. [Cases.list](apps/api/cases.ts#L55)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400) · path orgId string.

```http
GET /v1/orgs/demo/cases?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{id: string, goal: "inherit" / "sell" / "borrow", locale: "kn" / "en", locality: string, stage: "DRAFT" / "EVIDENCE_REVIEW" / "CHECKLIST_READY" / "APPROVAL_PENDING" / "ISSUED_ADVISORY" / "NEEDS_SOURCE" / "SPECIALIST_ROUTE" / "CLOSED" / "WITHDRAWN", revision: integer (minimum 1), version: integer (minimum 1), updatedAt: UTC ISO timestamp, packVersion: string / null}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/cases`

**Create case**. Creates draft, pins effective pack and writes initial snapshot. [Cases.create](apps/api/cases.ts#L28)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** UNKNOWN_FIXTURE_LOCALITY.

**Parameters** path orgId string · header idempotency-key string.

**Request shape** `{goal: "inherit" / "sell" / "borrow", locale: "kn" / "en", locality: string, purpose: "ADVICE" / "ADVICE_AND_SANDBOX", consentVersion: string, lenderCode?: string}`.

```http
POST /v1/orgs/demo/cases HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"goal":"inherit","locale":"kn","locality":"ka-demo","purpose":"ADVICE","consentVersion":"demo-consent-v1"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}`

**Read assigned case**. Projects current case material scope and readiness. [Cases.get](apps/api/cases.ts#L44)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, goal: "inherit" / "sell" / "borrow", locale: "kn" / "en", locality: string, stage: "DRAFT" / "EVIDENCE_REVIEW" / "CHECKLIST_READY" / "APPROVAL_PENDING" / "ISSUED_ADVISORY" / "NEEDS_SOURCE" / "SPECIALIST_ROUTE" / "CLOSED" / "WITHDRAWN", revision: integer (minimum 1), version: integer (minimum 1), updatedAt: UTC ISO timestamp, packVersion: string / null, purpose: "ADVICE" / "ADVICE_AND_SANDBOX", consentVersion: string, sourceCount: integer, readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", nextActionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", checkedAt: UTC ISO timestamp, help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}}`.

```json
{"id":"example-id","goal":"inherit","locale":"kn","locality":"ka-demo","stage":"DRAFT","revision":1,"version":1,"updatedAt":"2026-12-10T05:30:00Z","packVersion":"2026-12-10","purpose":"ADVICE","consentVersion":"demo-consent-v1","sourceCount":1,"readiness":"QUESTIONS_ONLY","nextActionCode":"ASK_REVENUE_REQUIREMENTS","checkedAt":"2026-12-10T05:30:00Z","help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}}}
```

### PATCH `/v1/orgs/{orgId}/cases/{caseId}`

**Update material case scope**. Updates declared inputs or refreshed policy and saves material revision. [Cases.patch](apps/api/cases.ts#L65)

**Authorization** O. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** UNKNOWN_FIXTURE_LOCALITY, LOCALITY_PINNED_TO_EVIDENCE.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{goal?: "inherit" / "sell" / "borrow", locale?: "kn" / "en", locality?: string, purpose?: "ADVICE" / "ADVICE_AND_SANDBOX", consentVersion?: string, lenderCode?: string, refreshPack?: boolean}`.

```http
PATCH /v1/orgs/demo/cases/synthetic-04 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"goal":"inherit"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/close`

**Record case close**. Closes and timestamps case; operator must be assigned. [Cases.transition](apps/api/cases.ts#L81)

**Authorization** O or A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{reason: "OPERATOR_REQUEST" / "RESIDENT_REQUEST" / "HOST_POLICY", authorized: true}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/close HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"reason":"OPERATOR_REQUEST","authorized":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/withdraw`

**Record case withdraw**. Withdraws and removes assignments; operator must be assigned. [Cases.transition](apps/api/cases.ts#L81)

**Authorization** O or A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{reason: "OPERATOR_REQUEST" / "RESIDENT_REQUEST" / "HOST_POLICY", authorized: true}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/withdraw HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"reason":"OPERATOR_REQUEST","authorized":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/assign`

**Assign verified staff**. Checks assigned identities have active eligible case roles. [Cases.assign](apps/api/cases.ts#L93)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{staff: [string] (0–12 items)}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/assign HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"staff":[]}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/sources/fixture`

**Attach server-owned synthetic evidence**. Resolves allowlisted fixture for synthetic profiles. [Cases.addFixture](apps/api/cases.ts#L112)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** FIXTURES_DISABLED, INVALID_SOURCE_DATE, CASE_SOURCE_LIMIT, SOURCE_VERSION_EXISTS.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{fixtureId: string}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/sources/fixture HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"fixtureId":"mutation-conflict-v1"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/sources/manual`

**Attach manually attested metadata**. Persists declared source metadata after validity and attestation checks. [Cases.addManual](apps/api/cases.ts#L122)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** FIXTURE_INPUT_REQUIRED, ATTESTATION_REQUIRED, INVALID_SOURCE_DATE, CASE_SOURCE_LIMIT, SOURCE_VERSION_EXISTS.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), reference: string (≤100), issuedOn: ISO date, dateText: string (≤120), version: string, pages: integer (minimum 1, maximum 15), attested: true}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/sources/manual HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"kind":"RTC","issuer":"Fictional revenue desk","reference":"fictional-reference","issuedOn":"2026-12-09","dateText":"9 December 2026","version":"2026-demo","pages":1,"attested":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/sources/import`

**Desk-only transient PDF or photo import**. Checks multipart metadata and signature, schedules local extraction and returns job ID. [Workers.upload](apps/api/workers.ts#L40)

**Authorization** O. **Success** 202. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** DESK_BUSY, DESK_HANDLE_EXPIRED.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{metadata: string, file: binary}`.

**Multipart fields** `metadata` is UTF-8 JSON `{kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), reference: string (≤100), issuedOn: ISO date, dateText: string (≤120), version: string}` and `file` is PDF/JPEG/PNG binary.

```http
POST /v1/orgs/demo/cases/synthetic-04/sources/import HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: multipart/form-data; boundary=<client-generated>

metadata = {"kind":"RTC","issuer":"Fictional revenue desk","reference":"fictional-reference","issuedOn":"2026-12-09","dateText":"9 December 2026","version":"2026-demo"}
file = @fictional-rtc.pdf;type=application/pdf
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/sources`

**List scoped evidence and reviewed field references**. Reads current or historical source metadata and fact pointers. [Cases.sources](apps/api/cases.ts#L154)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query revision? integer (minimum 1) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/sources HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{revision: integer (minimum 1), evaluatedAt: UTC ISO timestamp, packVersion: string / null, items: [{source: {kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), reference: string (≤100), issuedOn: ISO date, dateText: string (≤120), version: string, id: string, pages: integer (minimum 1), observedAt: UTC ISO timestamp, checkedAt: UTC ISO timestamp, assurance: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", custody: "DESK_TRANSIENT" / "STRUCTURED_ONLY", sha256?: string}, freshness: "CURRENT" / "STALE" / "PACK_UNAVAILABLE", reviewedFields: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, state: "CONFIRMED_FROM_SOURCE" / "REJECTED" / "DECLARED_ONLY" / "UNRESOLVED", reason: string}] (0–64 items)}] (0–32 items)}`.

```json
{"revision":1,"evaluatedAt":"2026-12-10T05:30:00Z","packVersion":"2026-12-10","items":[]}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/sources/{sourceId}`

**Read scoped evidence metadata**. Returns scoped source metadata and permitted stock candidates. [Cases.source](apps/api/cases.ts#L136)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string, sourceId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/sources/example-source HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{source: {kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), reference: string (≤100), issuedOn: ISO date, dateText: string (≤120), version: string, id: string, pages: integer (minimum 1), observedAt: UTC ISO timestamp, checkedAt: UTC ISO timestamp, assurance: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", custody: "DESK_TRANSIENT" / "STRUCTURED_ONLY", sha256?: string}, checkedAt: UTC ISO timestamp, candidates: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}}] (0–64 items)}`.

```json
{"source":{"kind":"RTC","issuer":"Fictional revenue desk","reference":"fictional-reference","issuedOn":"2026-12-09","dateText":"9 December 2026","version":"2026-demo","id":"example-id","pages":1,"observedAt":"2026-12-10T05:30:00Z","checkedAt":"2026-12-10T05:30:00Z","assurance":"DOCUMENT_PRESENTED","custody":"DESK_TRANSIENT"},"checkedAt":"2026-12-10T05:30:00Z","candidates":[]}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/facts/review`

**Review exact evidence fields**. Validates pointer and state, requires R for critical confirmations, computes findings. [Cases.review](apps/api/cases.ts#L171)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** INVALID_EVIDENCE_POINTER, DUPLICATE_EVIDENCE_POINTER, FIXTURE_INPUT_REQUIRED, RELATIONSHIP_REQUIRES_INDEPENDENT_SOURCE, CASE_FACT_LIMIT.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{entries: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, state: "CONFIRMED_FROM_SOURCE" / "REJECTED" / "DECLARED_ONLY" / "UNRESOLVED"}] (1–16 items)}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/facts/review HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"entries":[{"fieldCode":"PARCEL","original":"42/2A","pointer":{"sourceId":"example-source","pageIndex":0},"state":"CONFIRMED_FROM_SOURCE"}]}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/findings`

**Read case findings**. Returns mismatch or unresolved readings for requested revision. [Cases.projection](apps/api/cases.ts#L217)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query locale? "kn" / "en", revision? integer (minimum 1) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/findings?locale=kn HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{revision: integer (minimum 1), checkedAt: UTC ISO timestamp, items: [{findingId: string (≤8000), fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", state: "UNRESOLVED", reason: string, blocking: true, sources: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–64 items)}] (0–64 items)}`.

```json
{"revision":1,"checkedAt":"2026-12-10T05:30:00Z","items":[]}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/checklist`

**Read case checklist**. Returns dated goal readiness, questions and cited indicators. [Cases.projection](apps/api/cases.ts#L217)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query locale? "kn" / "en", revision? integer (minimum 1) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/checklist?locale=kn HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{revision: integer (minimum 1), goal: "inherit" / "sell" / "borrow", questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", checkedAt: UTC ISO timestamp, packVersion: string / null, readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", items: [{code: string, state: string, sourceIds: [string] (0–64 items)}] (0–64 items), lender?: {code: string, label: string (≤100), product: string (≤100), validUntil: ISO date}, guidance: {locale: "kn" / "en", actions: [{code: string, state: string, desk: "REVENUE" / "REGISTRATION" / "SURVEY" / "LENDER", deskLabel: string (≤120), question: string (≤400), reasonText: string (≤400), sourceKind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE" / null, field: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY" / null, itemLabel: string (≤120) / null, evidence: [{id: string, kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), issuedOn: ISO date, checkedAt: UTC ISO timestamp, freshness: "CURRENT" / "STALE" / "UNKNOWN"}] (0–64 items), readings: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–128 items)}] (0–64 items), inheritance: {recordedHolders: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, state: "CONFIRMED_FROM_SOURCE" / "REJECTED" / "DECLARED_ONLY" / "UNRESOLVED", checkedAt: UTC ISO timestamp}] (0–128 items), declaredRelationships: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, state: "CONFIRMED_FROM_SOURCE" / "REJECTED" / "DECLARED_ONLY" / "UNRESOLVED", checkedAt: UTC ISO timestamp}] (0–128 items)} / null}, borrowingValuation: {status: "NOT_EVALUATED" / "RECHECK_REQUIRED" / "NUMERIC_RELEASE_PAUSED", result: null} / {status: "EVALUATED", result: {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "ABSTAINED", reason: string, nextActionCode: string} / {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "RANGE", currency: "INR", unit: "PAISE", minPaise: string (≤50), maxPaise: string (≤50), count: integer (minimum 1), confidence: "LOW" / "MODERATE", method: "MIN_MAX" / "P10_P90", sampledFrom: ISO date, sampledTo: ISO date}, advice: {reasonText: string (≤400), question: string (≤400)} / null} / null}`.

```json
{"revision":1,"goal":"inherit","questionCode":"ASK_REVENUE_REQUIREMENTS","checkedAt":"2026-12-10T05:30:00Z","packVersion":"2026-12-10","readiness":"QUESTIONS_ONLY","items":[],"guidance":{"locale":"kn","actions":[],"inheritance":{"recordedHolders":[],"declaredRelationships":[]}},"borrowingValuation":{"status":"NOT_EVALUATED","result":null}}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/explanation`

**Read case explanation**. Localizes source-linked explanation, assisted data and eligible valuation state. [Cases.projection](apps/api/cases.ts#L217)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query locale? "kn" / "en", revision? integer (minimum 1) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/explanation?locale=kn HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{revision: integer (minimum 1), locale: "kn" / "en", readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", checkedAt: UTC ISO timestamp, approvedOffice: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null, lines: [{messageId: string (≤120), locale: "kn" / "en", state: string, reason: string, uncertainty: string, lineText: string (≤600), sourceRefs: [string] (0–64 items), nextActionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", audioAssetId: string / null, readBack: boolean, redactionScope: string, order: integer (minimum 0)}] (0–64 items), assistance: {oneItemAtATime: boolean, repeat: boolean, pause: boolean, readBack: string (≤400), teachBack: string (≤400), noPhone: string (≤400)}, help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, guidance: {locale: "kn" / "en", actions: [{code: string, state: string, desk: "REVENUE" / "REGISTRATION" / "SURVEY" / "LENDER", deskLabel: string (≤120), question: string (≤400), reasonText: string (≤400), sourceKind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE" / null, field: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY" / null, itemLabel: string (≤120) / null, evidence: [{id: string, kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), issuedOn: ISO date, checkedAt: UTC ISO timestamp, freshness: "CURRENT" / "STALE" / "UNKNOWN"}] (0–64 items), readings: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–128 items)}] (0–64 items), inheritance: {recordedHolders: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, state: "CONFIRMED_FROM_SOURCE" / "REJECTED" / "DECLARED_ONLY" / "UNRESOLVED", checkedAt: UTC ISO timestamp}] (0–128 items), declaredRelationships: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, state: "CONFIRMED_FROM_SOURCE" / "REJECTED" / "DECLARED_ONLY" / "UNRESOLVED", checkedAt: UTC ISO timestamp}] (0–128 items)} / null}, borrowingValuation: {status: "NOT_EVALUATED" / "RECHECK_REQUIRED" / "NUMERIC_RELEASE_PAUSED", result: null} / {status: "EVALUATED", result: {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "ABSTAINED", reason: string, nextActionCode: string} / {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "RANGE", currency: "INR", unit: "PAISE", minPaise: string (≤50), maxPaise: string (≤50), count: integer (minimum 1), confidence: "LOW" / "MODERATE", method: "MIN_MAX" / "P10_P90", sampledFrom: ISO date, sampledTo: ISO date}, advice: {reasonText: string (≤400), question: string (≤400)} / null} / null}`.

```json
{"revision":1,"locale":"kn","readiness":"QUESTIONS_ONLY","checkedAt":"2026-12-10T05:30:00Z","approvedOffice":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"lines":[],"assistance":{"oneItemAtATime":true,"repeat":true,"pause":true,"readBack":"2026-12-10T05:30:00Z","teachBack":"2026-12-10T05:30:00Z","noPhone":"2026-12-10T05:30:00Z"},"help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"guidance":{"locale":"kn","actions":[],"inheritance":{"recordedHolders":[],"declaredRelationships":[]}},"borrowingValuation":{"status":"NOT_EVALUATED","result":null}}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/recompute`

**Recompute deterministic projection**. Checks ETag and regenerates a read-only deterministic projection. [Cases.recompute](apps/api/cases.ts#L250)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string · header if-match string.

**Request shape** `{}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/recompute HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
if-match: "v1"
Content-Type: application/json

{}
```

**Response shape** `{revision: integer (minimum 1), checklist: {goal: "inherit" / "sell" / "borrow", questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", checkedAt: UTC ISO timestamp, packVersion: string / null, readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", items: [{code: string, state: string, sourceIds: [string] (0–64 items)}] (0–64 items), lender?: {code: string, label: string (≤100), product: string (≤100), validUntil: ISO date}}, findings: [{findingId: string (≤8000), fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", state: "UNRESOLVED", reason: string, blocking: true, sources: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–64 items)}] (0–64 items)}`.

```json
{"revision":1,"checklist":{"goal":"inherit","questionCode":"ASK_REVENUE_REQUIREMENTS","checkedAt":"2026-12-10T05:30:00Z","packVersion":"2026-12-10","readiness":"QUESTIONS_ONLY","items":[]},"findings":[]}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/comparables`

**Stage a comparable sale**. Validates source, date and limits, stores pending comparable. [Cases.comparable](apps/api/cases.ts#L258)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** FIXTURE_INPUT_REQUIRED, INVALID_COMPARABLE_OR_LIMIT.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{sourceId: string, locality: string, landType: "AGRICULTURAL" / "OTHER", transactionRef: string, group: string, completedOn: ISO date, considerationPaise: string, extent: string (≤48), saleKind: "COMPLETED" / "LISTING", related: boolean}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/comparables HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"sourceId":"example-source","locality":"ka-demo","landType":"AGRICULTURAL","transactionRef":"2026-12-10","group":"2026-12-10","completedOn":"2026-12-10","considerationPaise":"98000000","extent":"1.5 acre","saleKind":"COMPLETED","related":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/comparables/{id}/review`

**Review a proposed comparable**. Saves included/excluded decision and changes revision. [Cases.comparableReview](apps/api/cases.ts#L270)

**Authorization** R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string, id string · header idempotency-key string, if-match string.

**Request shape** `{include: boolean, reason: string}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/comparables/example-id/review HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"include":true,"reason":"2026-12-10"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/valuation/evaluate`

**Evaluate evidence range or abstain**. Computes evidence-gated value and stores candidate by ID. [Cases.valuation](apps/api/cases.ts#L288)

**Authorization** O,R. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{comparableIds?: [string] (0–40 items)}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/valuation/evaluate HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/valuations/{id}`

**Read valuation candidate**. Reads stored range or abstention under numeric-release policy. [Cases.valuations](apps/api/cases.ts#L305)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** NUMERIC_RELEASE_PAUSED.

**Parameters** path orgId string, caseId string, id string.

```http
GET /v1/orgs/demo/cases/synthetic-04/valuations/example-id HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "ABSTAINED", reason: string, nextActionCode: string} / {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "RANGE", currency: "INR", unit: "PAISE", minPaise: string (≤50), maxPaise: string (≤50), count: integer (minimum 1), confidence: "LOW" / "MODERATE", method: "MIN_MAX" / "P10_P90", sampledFrom: ISO date, sampledTo: ISO date}`.

```json
{"id":"example-id","checkedAt":"2026-12-10T05:30:00Z","methodVersion":"2026-12-10","packVersion":"2026-12-10","reviewedRevision":1,"sourceRefs":[],"basis":"INDICATIVE_COMPLETED_SALES","environment":"SYNTHETIC","status":"ABSTAINED","reason":"2026-12-10","nextActionCode":"2026-12-10"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/agent-runs`

**Start bounded advisory planning**. Pins material and returns durable run; optionally claims allowed synthetic request. [Workers.agent](apps/api/workers.ts#L110)

**Authorization** O,R. **Success** 202. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** FIXTURE_MODEL_SCOPE_REQUIRED, WORKER_BUSY.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{fixtureId?: string}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/agent-runs HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/agent-runs/{id}`

**Read bounded advisory trace**. Returns plan, model state, timeout fallback and stale signal. [Workers.run](apps/api/workers.ts#L125)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string, id string.

```http
GET /v1/orgs/demo/cases/synthetic-04/agent-runs/example-id HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, revision: integer (minimum 1), goal: "inherit" / "sell" / "borrow", state: string, expiresAt: UTC ISO timestamp, steps: [string] (0–5 items), sourceIds: [string] (0–64 items), packVersion: string / null, reason: string, nextActionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", provider: string, providerEngine?: "GEMINI" / "LYZR", providerSuggestion?: string, providerMs?: integer (minimum 0), stale: boolean}`.

```json
{"id":"example-id","revision":1,"goal":"inherit","state":"2026-12-10","expiresAt":"2026-12-10T05:30:00Z","steps":[],"sourceIds":[],"packVersion":"2026-12-10","reason":"2026-12-10","nextActionCode":"ASK_REVENUE_REQUIREMENTS","provider":"2026-12-10","stale":true}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/records`

**List case proposal decisions and recorded outcomes**. Pages proposals and evidence-bound historical decisions/availability. [Effects.records](apps/api/effects.ts#L122)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/records?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{id: string, kind: "ISSUE_PACKET" / "SANDBOX_QUESTION", audience: "APPLICANT_PRINT" / "STAFF_REVIEW" / "MOCK_OFFICE", revision: integer (minimum 1), historical: boolean, createdAt: UTC ISO timestamp, expiresAt: UTC ISO timestamp, decision: "PENDING" / "APPROVED" / "REJECTED", decidedAt: UTC ISO timestamp / null, decisionReason: "SCOPE_REVIEWED" / "EVIDENCE_REVIEWED" / "REVIEW_DECLINED" / "EVIDENCE_INCOMPLETE" / "OUTSIDE_SCOPE" / null, reviewedDigest: string / null, packet: {id: string, issuedAt: UTC ISO timestamp, contentHash: string, status: "AVAILABLE" / "REVIEW_REQUIRED"} / null, sandbox: {id: string, environment: "SANDBOX", storedStatus: "QUEUED" / "ACKED_SANDBOX" / "UNKNOWN_RESULT" / "FAILED" / "EXPIRED" / "NEEDS_REVIEW", receivedAt: UTC ISO timestamp / null} / null}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/proposals`

**Pin a consequential proposal**. Constructs audience/action-bound payload with digest and expiry. [Effects.propose](apps/api/effects.ts#L82)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** CURRENT_PACK_REQUIRED, ACTION_SCOPE_MISMATCH, SANDBOX_SCOPE_UNAVAILABLE, SOURCE_REVIEW_REQUIRED, PACKET_RELEASE_UNAVAILABLE.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{kind: "ISSUE_PACKET" / "SANDBOX_QUESTION", audience: "APPLICANT_PRINT" / "STAFF_REVIEW" / "MOCK_OFFICE", questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", expiresMinutes?: integer (minimum 1, maximum 60)}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/proposals HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"kind":"ISSUE_PACKET","audience":"APPLICANT_PRINT","questionCode":"ASK_REVENUE_REQUIREMENTS"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/proposals/{id}`

**Inspect exact proposal**. Returns proposal and authorized projection for decision. [Effects.proposal](apps/api/effects.ts#L101)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string, id string.

```http
GET /v1/orgs/demo/cases/synthetic-04/proposals/example-id HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, caseId: string, revision: integer (minimum 1), packVersion: string, proposer: string, kind: "ISSUE_PACKET" / "SANDBOX_QUESTION", audience: "APPLICANT_PRINT" / "STAFF_REVIEW" / "MOCK_OFFICE", questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", purpose: "ADVICE" / "ADVICE_AND_SANDBOX", locality: string, expiresAt: UTC ISO timestamp, digest: string, createdAt: UTC ISO timestamp, projection?: {kind: "ADVISORY_PACKET", audience: "APPLICANT_PRINT" / "STAFF_REVIEW" / "MOCK_OFFICE", locale: "kn" / "en", preparedAt: UTC ISO timestamp, revision: integer (minimum 1), template: string, nextStep?: {code: string, desk: string, deskLabel: string (≤120), question: string (≤400)}, packVersion: string / null, readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, approvedOffice: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null, sources: [{id: string, kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), issuedOn: ISO date, dateText: string (≤120), checkedAt: UTC ISO timestamp, assurance: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", reference?: string (≤100)}] (0–64 items), findings: [{findingId: string (≤8000), fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", state: "UNRESOLVED", reason: string, blocking: true, sources: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–64 items)}] (0–64 items), verifiedFacts: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, checkedAt: UTC ISO timestamp, value: {type: "TEXT" / "PARCEL" / "AREA", canonical: string (≤200), unit?: "ACRE"}}] (0–64 items), valuation: {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "ABSTAINED", reason: string, nextActionCode: string} / {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "RANGE", currency: "INR", unit: "PAISE", minPaise: string (≤50), maxPaise: string (≤50), count: integer (minimum 1), confidence: "LOW" / "MODERATE", method: "MIN_MAX" / "P10_P90", sampledFrom: ISO date, sampledTo: ISO date} / null, report: {locale: "kn" / "en", title: string (≤200), subheading: string (≤500), sections: [{heading: string (≤300), lines: [string (≤750)] (0–120 items)}] (0–64 items), footer: string (≤400)}}}`.

```json
{"id":"example-id","caseId":"synthetic-04","revision":1,"packVersion":"2026-12-10","proposer":"2026-12-10","kind":"ISSUE_PACKET","audience":"APPLICANT_PRINT","questionCode":"ASK_REVENUE_REQUIREMENTS","purpose":"ADVICE","locality":"ka-demo","expiresAt":"2026-12-10T05:30:00Z","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","createdAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/proposals/{id}/decision`

**Independently decide exact proposal**. Validates current scope and exact digest then records approve or decline. [Effects.decision](apps/api/effects.ts#L153)

**Authorization** R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** PROPOSAL_DIGEST_MISMATCH, PROPOSAL_ALREADY_DECIDED, DECISION_REASON_MISMATCH, APPROVAL_EXPIRED, APPROVAL_REVISION_STALE, APPROVAL_PACK_STALE, VALUATION_RECHECK_REQUIRED, CURRENT_PACK_REQUIRED, ACTION_SCOPE_MISMATCH, SANDBOX_SCOPE_UNAVAILABLE, SOURCE_REVIEW_REQUIRED, PACKET_RELEASE_UNAVAILABLE, PROPOSER_SCOPE_REVOKED, REVIEWER_SCOPE_REVOKED.

**Parameters** path orgId string, caseId string, id string · header idempotency-key string.

**Request shape** `{approve: boolean, digest: string, reason?: "SCOPE_REVIEWED" / "EVIDENCE_REVIEWED" / "REVIEW_DECLINED" / "EVIDENCE_INCOMPLETE" / "OUTSIDE_SCOPE"}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/proposals/example-id/decision HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"approve":true,"digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/approved-actions/{approvalId}/enqueue`

**Enqueue one sandbox task per approval**. Creates one sandbox task per eligible approval. [Effects.enqueue](apps/api/effects.ts#L184)

**Authorization** R. **Success** 202. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** APPROVAL_SCOPE_MISMATCH, PROPOSAL_DIGEST_MISMATCH, APPROVAL_EXPIRED, APPROVAL_REVISION_STALE, APPROVAL_PACK_STALE, VALUATION_RECHECK_REQUIRED, CURRENT_PACK_REQUIRED, ACTION_SCOPE_MISMATCH, SANDBOX_SCOPE_UNAVAILABLE, SOURCE_REVIEW_REQUIRED, PACKET_RELEASE_UNAVAILABLE, PROPOSER_SCOPE_REVOKED, REVIEWER_SCOPE_REVOKED.

**Parameters** path orgId string, caseId string, approvalId string · header idempotency-key string.

**Request shape** `{}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/approved-actions/example-approval/enqueue HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/actions/{actionId}`

**Reconcile sandbox state**. Checks queued eligibility and receipt integrity. [Effects.action](apps/api/effects.ts#L201)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, caseId string, actionId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/actions/example-action HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{actionId: string, questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", locality: string, packVersion: string, expiresAt: UTC ISO timestamp, environment: "SANDBOX", status: "QUEUED" / "ACKED_SANDBOX" / "UNKNOWN_RESULT" / "FAILED" / "EXPIRED" / "NEEDS_REVIEW", receipt: {kind: "SANDBOX_ACKNOWLEDGEMENT", actionId: string, receiptKey: string, receivedAt: UTC ISO timestamp, environment: "SANDBOX"} / null}`.

```json
{"actionId":"example-action","questionCode":"ASK_REVENUE_REQUIREMENTS","locality":"ka-demo","packVersion":"2026-12-10","expiresAt":"2026-12-10T05:30:00Z","environment":"SANDBOX","status":"QUEUED","receipt":{"kind":"SANDBOX_ACKNOWLEDGEMENT","actionId":"example-action","receiptKey":"2026-12-10","receivedAt":"2026-12-10T05:30:00Z","environment":"SANDBOX"}}
```

### GET `/v1/orgs/{orgId}/sandbox/inbox`

**Pull minimized sandbox tasks**. Reads minimal eligible queue rows without access to source evidence. [Effects.inbox](apps/api/effects.ts#L238)

**Authorization** M. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** APPROVAL_SCOPE_MISMATCH, PROPOSAL_DIGEST_MISMATCH, APPROVAL_EXPIRED, APPROVAL_REVISION_STALE, APPROVAL_PACK_STALE, VALUATION_RECHECK_REQUIRED.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400) · path orgId string.

```http
GET /v1/orgs/demo/sandbox/inbox?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{actionId: string, questionCode: "ASK_REVENUE_REQUIREMENTS" / "ASK_SURVEY_REQUIREMENTS" / "ASK_LENDER_REQUIREMENTS", locality: string, packVersion: string, expiresAt: UTC ISO timestamp, environment: "SANDBOX", status: "QUEUED" / "ACKED_SANDBOX" / "UNKNOWN_RESULT" / "FAILED" / "EXPIRED" / "NEEDS_REVIEW"}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/sandbox/inbox/{actionId}/ack`

**Commit independent deterministic sandbox receipt**. Validates deterministic receipt key, approval and active task before atomic ack. [Effects.ack](apps/api/effects.ts#L258)

**Authorization** M. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** RECEIPT_CONFLICT, APPROVAL_SCOPE_MISMATCH, PROPOSAL_DIGEST_MISMATCH, APPROVAL_EXPIRED, APPROVAL_REVISION_STALE, APPROVAL_PACK_STALE, VALUATION_RECHECK_REQUIRED.

**Parameters** path orgId string, actionId string · header idempotency-key string.

**Request shape** `{receiptKey: string}`.

```http
POST /v1/orgs/demo/sandbox/inbox/example-action/ack HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"receiptKey":"2026-12-10"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/packets`

**Issue approved advisory snapshot**. Validates approval and venue release rules, persists snapshot and local receipt. [Effects.issue](apps/api/effects.ts#L290)

**Authorization** R. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** PACKET_INTEGRITY_MISMATCH, PACKET_SCOPE_UNAVAILABLE, APPROVAL_SCOPE_MISMATCH, PROPOSAL_DIGEST_MISMATCH, APPROVAL_EXPIRED, APPROVAL_REVISION_STALE, APPROVAL_PACK_STALE, VALUATION_RECHECK_REQUIRED, CURRENT_PACK_REQUIRED, ACTION_SCOPE_MISMATCH, SANDBOX_SCOPE_UNAVAILABLE, SOURCE_REVIEW_REQUIRED, PACKET_RELEASE_UNAVAILABLE, PROPOSER_SCOPE_REVOKED, REVIEWER_SCOPE_REVOKED.

**Parameters** path orgId string, caseId string · header idempotency-key string.

**Request shape** `{approvalId: string}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/packets HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"approvalId":"example-approval"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/packets/{packetId}`

**View authorized advisory packet**. Checks release rights, integrity/receipt, current revision and scope. [Effects.packet](apps/api/effects.ts#L144)

**Authorization** O,R and audience. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** PACKET_RELEASE_UNAVAILABLE, PACKET_INTEGRITY_MISMATCH, PACKET_REVIEW_REQUIRED, CURRENT_PACK_REQUIRED.

**Parameters** path orgId string, caseId string, packetId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/packets/example-packet HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, contentHash: string, approvalId: string, issuedAt: UTC ISO timestamp, projection: {kind: "ADVISORY_PACKET", audience: "APPLICANT_PRINT" / "STAFF_REVIEW" / "MOCK_OFFICE", locale: "kn" / "en", preparedAt: UTC ISO timestamp, revision: integer (minimum 1), template: string, nextStep?: {code: string, desk: string, deskLabel: string (≤120), question: string (≤400)}, packVersion: string / null, readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, approvedOffice: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null, sources: [{id: string, kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), issuedOn: ISO date, dateText: string (≤120), checkedAt: UTC ISO timestamp, assurance: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", reference?: string (≤100)}] (0–64 items), findings: [{findingId: string (≤8000), fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", state: "UNRESOLVED", reason: string, blocking: true, sources: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–64 items)}] (0–64 items), verifiedFacts: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, checkedAt: UTC ISO timestamp, value: {type: "TEXT" / "PARCEL" / "AREA", canonical: string (≤200), unit?: "ACRE"}}] (0–64 items), valuation: {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "ABSTAINED", reason: string, nextActionCode: string} / {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "RANGE", currency: "INR", unit: "PAISE", minPaise: string (≤50), maxPaise: string (≤50), count: integer (minimum 1), confidence: "LOW" / "MODERATE", method: "MIN_MAX" / "P10_P90", sampledFrom: ISO date, sampledTo: ISO date} / null, report: {locale: "kn" / "en", title: string (≤200), subheading: string (≤500), sections: [{heading: string (≤300), lines: [string (≤750)] (0–120 items)}] (0–64 items), footer: string (≤400)}}, localReceipt: {kind: "LOCAL_DESK_RECEIPT", issuedAt: UTC ISO timestamp, recordId: string, locale: "kn" / "en", label: string (≤120)}}`.

```json
{"id":"example-id","contentHash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","approvalId":"example-approval","issuedAt":"2026-12-10T05:30:00Z","projection":{"kind":"ADVISORY_PACKET","audience":"APPLICANT_PRINT","locale":"kn","preparedAt":"2026-12-10T05:30:00Z","revision":1,"template":"2026-12-10","packVersion":"2026-12-10","readiness":"QUESTIONS_ONLY","help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"approvedOffice":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"sources":[],"findings":[],"verifiedFacts":[],"valuation":{"id":"example-id","checkedAt":"2026-12-10T05:30:00Z","methodVersion":"2026-12-10","packVersion":"2026-12-10","reviewedRevision":1,"sourceRefs":[],"basis":"INDICATIVE_COMPLETED_SALES","environment":"SYNTHETIC","status":"ABSTAINED","reason":"2026-12-10","nextActionCode":"2026-12-10"},"report":{"locale":"kn","title":"2026-12-10T05:30:00Z","subheading":"2026-12-10T05:30:00Z","sections":[],"footer":"2026-12-10T05:30:00Z"}},"localReceipt":{"kind":"LOCAL_DESK_RECEIPT","issuedAt":"2026-12-10T05:30:00Z","recordId":"2026-12-10","locale":"kn","label":"2026-12-10T05:30:00Z"}}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/packets/{packetId}/peek`

**View authorized advisory packet**. Checks release rights, integrity/receipt, current revision and scope. [Effects.packet](apps/api/effects.ts#L144)

**Authorization** O,R and audience. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** PACKET_RELEASE_UNAVAILABLE, PACKET_INTEGRITY_MISMATCH, PACKET_REVIEW_REQUIRED, CURRENT_PACK_REQUIRED.

**Parameters** path orgId string, caseId string, packetId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/packets/example-packet/peek HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, contentHash: string, approvalId: string, issuedAt: UTC ISO timestamp, projection: {kind: "ADVISORY_PACKET", audience: "APPLICANT_PRINT" / "STAFF_REVIEW" / "MOCK_OFFICE", locale: "kn" / "en", preparedAt: UTC ISO timestamp, revision: integer (minimum 1), template: string, nextStep?: {code: string, desk: string, deskLabel: string (≤120), question: string (≤400)}, packVersion: string / null, readiness: "QUESTIONS_ONLY" / "REVIEW_REQUIRED" / "SOURCE_UNAVAILABLE" / "READY_FOR_LENDER_ENQUIRY" / "READY_FOR_TITLE_AND_SURVEY_ENQUIRY" / "READY_FOR_REVENUE_ENQUIRY" / "AWAITING_LENDER", help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, approvedOffice: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null, sources: [{id: string, kind: "RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE", issuer: string (≤120), issuedOn: ISO date, dateText: string (≤120), checkedAt: UTC ISO timestamp, assurance: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", reference?: string (≤100)}] (0–64 items), findings: [{findingId: string (≤8000), fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", state: "UNRESOLVED", reason: string, blocking: true, sources: [{original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, reason: string}] (0–64 items)}] (0–64 items), verifiedFacts: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}, checkedAt: UTC ISO timestamp, value: {type: "TEXT" / "PARCEL" / "AREA", canonical: string (≤200), unit?: "ACRE"}}] (0–64 items), valuation: {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "ABSTAINED", reason: string, nextActionCode: string} / {id: string, checkedAt: UTC ISO timestamp, methodVersion: string, packVersion: string / null, reviewedRevision: integer (minimum 1), sourceRefs: [string] (0–64 items), basis: "INDICATIVE_COMPLETED_SALES", environment: "SYNTHETIC" / "AUTHORIZED_DESK", status: "RANGE", currency: "INR", unit: "PAISE", minPaise: string (≤50), maxPaise: string (≤50), count: integer (minimum 1), confidence: "LOW" / "MODERATE", method: "MIN_MAX" / "P10_P90", sampledFrom: ISO date, sampledTo: ISO date} / null, report: {locale: "kn" / "en", title: string (≤200), subheading: string (≤500), sections: [{heading: string (≤300), lines: [string (≤750)] (0–120 items)}] (0–64 items), footer: string (≤400)}}, localReceipt: {kind: "LOCAL_DESK_RECEIPT", issuedAt: UTC ISO timestamp, recordId: string, locale: "kn" / "en", label: string (≤120)}}`.

```json
{"id":"example-id","contentHash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","approvalId":"example-approval","issuedAt":"2026-12-10T05:30:00Z","projection":{"kind":"ADVISORY_PACKET","audience":"APPLICANT_PRINT","locale":"kn","preparedAt":"2026-12-10T05:30:00Z","revision":1,"template":"2026-12-10","packVersion":"2026-12-10","readiness":"QUESTIONS_ONLY","help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"approvedOffice":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"sources":[],"findings":[],"verifiedFacts":[],"valuation":{"id":"example-id","checkedAt":"2026-12-10T05:30:00Z","methodVersion":"2026-12-10","packVersion":"2026-12-10","reviewedRevision":1,"sourceRefs":[],"basis":"INDICATIVE_COMPLETED_SALES","environment":"SYNTHETIC","status":"ABSTAINED","reason":"2026-12-10","nextActionCode":"2026-12-10"},"report":{"locale":"kn","title":"2026-12-10T05:30:00Z","subheading":"2026-12-10T05:30:00Z","sections":[],"footer":"2026-12-10T05:30:00Z"}},"localReceipt":{"kind":"LOCAL_DESK_RECEIPT","issuedAt":"2026-12-10T05:30:00Z","recordId":"2026-12-10","locale":"kn","label":"2026-12-10T05:30:00Z"}}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/packets/{packetId}/pdf`

**Render authorized offline A4 PDF**. Validates packet before and after local PDF rendering. [Effects.pdf](apps/api/effects.ts#L332)

**Authorization** O,R and audience. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** PACKET_REVIEW_REQUIRED, PACKET_RELEASE_UNAVAILABLE, PACKET_INTEGRITY_MISMATCH, CURRENT_PACK_REQUIRED.

**Parameters** path orgId string, caseId string, packetId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/packets/example-packet/pdf HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

Response example has Content-Type application/pdf, inline filename lira-advisory.pdf and X-Content-Sha256, followed by PDF bytes.

### POST `/v1/orgs/{orgId}/cases/{caseId}/events/official`

**Stage a supplied official source event**. Stages one source-backed event with supplied date and disposition. [Cases.official](apps/api/cases.ts#L314)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** OFFICIAL_SOURCE_TYPE_REQUIRED, SOURCE_EVENT_CONFLICT.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{sourceId: string, kind: "NOTICE" / "REQUEST" / "OFFICIAL_STATUS", disposition: "AVAILABLE" / "CONFLICT" / "UNAVAILABLE", timezone?: "Asia/Kolkata"}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/events/official HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"sourceId":"example-source","kind":"NOTICE","disposition":"AVAILABLE"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/events/{id}/verify`

**Independently verify supplied official event**. Checks refs and current assurance, separately records verification or rejection. [Cases.verify](apps/api/cases.ts#L335)

**Authorization** R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** SOURCE_EVENT_ALREADY_REVIEWED.

**Parameters** path orgId string, caseId string, id string · header idempotency-key string, if-match string.

**Request shape** `{confirmed: boolean}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/events/example-id/verify HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"confirmed":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/reminders`

**Schedule internal reminder**. Validates internal due time and label without making an official deadline. [Cases.reminder](apps/api/cases.ts#L353)

**Authorization** O. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** INVALID_INTERNAL_DUE_DATE.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{dueAt: UTC ISO timestamp, label: "REVIEW_SOURCE" / "RETURN_TO_DESK" / "CHECK_STATUS"}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/reminders HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"dueAt":"2026-12-11T05:30:00Z","label":"REVIEW_SOURCE"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/timeline`

**Read case timeline**. Pages scoped events and independently computes summary. [Cases.history](apps/api/cases.ts#L365)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/timeline?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{id: string, kind: "INTERNAL_REMINDER", state: string, label: string, internalDueAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, due: boolean} / {id: string, kind: "VERIFIED_SOURCE_UPDATE", eventKind: string, state: string, availability: string, issuer: string (≤120), sourceId: string, sourceVersion: string, sourceDateText: string (≤120), issuedOn: ISO date, observedAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, checkedAt: UTC ISO timestamp / null, timezone: "Asia/Kolkata" / null, evidence: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", nextStep: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp, help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, nextStep: string (≤500), followUp: {nextReminder: {id: string, kind: "INTERNAL_REMINDER", state: string, label: string, internalDueAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, due: boolean} / null, latestVerifiedSource: {id: string, kind: "VERIFIED_SOURCE_UPDATE", eventKind: string, state: string, availability: string, issuer: string (≤120), sourceId: string, sourceVersion: string, sourceDateText: string (≤120), issuedOn: ISO date, observedAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, checkedAt: UTC ISO timestamp / null, timezone: "Asia/Kolkata" / null, evidence: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", nextStep: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null} / null, latestSandboxHandoff: {id: string, kind: "SANDBOX_HANDOFF", environment: "SANDBOX", status: "QUEUED" / "ACKED_SANDBOX" / "UNKNOWN_RESULT" / "FAILED" / "EXPIRED" / "NEEDS_REVIEW", createdAt: UTC ISO timestamp, expiresAt: UTC ISO timestamp, receipt: {kind: "SANDBOX_ACKNOWLEDGEMENT", receivedAt: UTC ISO timestamp} / null} / null}}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z","help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"nextStep":"2026-12-10T05:30:00Z","followUp":{"nextReminder":{"id":"example-id","kind":"INTERNAL_REMINDER","state":"2026-12-10","label":"2026-12-10","internalDueAt":"2026-12-10T05:30:00Z","createdAt":"2026-12-10T05:30:00Z","due":true},"latestVerifiedSource":{"id":"example-id","kind":"VERIFIED_SOURCE_UPDATE","eventKind":"2026-12-10","state":"2026-12-10","availability":"2026-12-10","issuer":"Fictional revenue desk","sourceId":"example-source","sourceVersion":"2026-12-10","sourceDateText":"2026-12-10T05:30:00Z","issuedOn":"2026-12-09","observedAt":"2026-12-10T05:30:00Z","createdAt":"2026-12-10T05:30:00Z","checkedAt":"2026-12-10T05:30:00Z","timezone":"Asia/Kolkata","evidence":"DOCUMENT_PRESENTED","nextStep":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"latestSandboxHandoff":{"id":"example-id","kind":"SANDBOX_HANDOFF","environment":"SANDBOX","status":"QUEUED","createdAt":"2026-12-10T05:30:00Z","expiresAt":"2026-12-10T05:30:00Z","receipt":{"kind":"SANDBOX_ACKNOWLEDGEMENT","receivedAt":"2026-12-10T05:30:00Z"}}}}
```

### GET `/v1/orgs/{orgId}/cases/{caseId}/alerts`

**Read case alerts**. Uses alert selection and independent reminder/source/sandbox summary. [Cases.history](apps/api/cases.ts#L365)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400) · path orgId string, caseId string.

```http
GET /v1/orgs/demo/cases/synthetic-04/alerts?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{id: string, kind: "INTERNAL_REMINDER", state: string, label: string, internalDueAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, due: boolean} / {id: string, kind: "VERIFIED_SOURCE_UPDATE", eventKind: string, state: string, availability: string, issuer: string (≤120), sourceId: string, sourceVersion: string, sourceDateText: string (≤120), issuedOn: ISO date, observedAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, checkedAt: UTC ISO timestamp / null, timezone: "Asia/Kolkata" / null, evidence: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", nextStep: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp, help: {locality: string, version: string, checkedOn: ISO date, state: "PUBLISHED" / "STALE_USE_ALTERNATE", locale: "kn" / "en", synthetic: boolean, walkIn: true, phoneRequired: false, primary: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}, alternate: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)}}, nextStep: string (≤500), followUp: {nextReminder: {id: string, kind: "INTERNAL_REMINDER", state: string, label: string, internalDueAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, due: boolean} / null, latestVerifiedSource: {id: string, kind: "VERIFIED_SOURCE_UPDATE", eventKind: string, state: string, availability: string, issuer: string (≤120), sourceId: string, sourceVersion: string, sourceDateText: string (≤120), issuedOn: ISO date, observedAt: UTC ISO timestamp, createdAt: UTC ISO timestamp, checkedAt: UTC ISO timestamp / null, timezone: "Asia/Kolkata" / null, evidence: "DOCUMENT_PRESENTED" / "MANUAL_ATTESTATION" / "AUTHORIZED_VERIFIED_SOURCE" / "FIXTURE_ONLY", nextStep: {name: string (≤500), walkIn: string (≤500), hours: string (≤500)} / null} / null, latestSandboxHandoff: {id: string, kind: "SANDBOX_HANDOFF", environment: "SANDBOX", status: "QUEUED" / "ACKED_SANDBOX" / "UNKNOWN_RESULT" / "FAILED" / "EXPIRED" / "NEEDS_REVIEW", createdAt: UTC ISO timestamp, expiresAt: UTC ISO timestamp, receipt: {kind: "SANDBOX_ACKNOWLEDGEMENT", receivedAt: UTC ISO timestamp} / null} / null}}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z","help":{"locality":"ka-demo","version":"2026-demo","checkedOn":"2026-12-10","state":"PUBLISHED","locale":"kn","synthetic":true,"walkIn":true,"phoneRequired":false,"primary":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"},"alternate":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"nextStep":"2026-12-10T05:30:00Z","followUp":{"nextReminder":{"id":"example-id","kind":"INTERNAL_REMINDER","state":"2026-12-10","label":"2026-12-10","internalDueAt":"2026-12-10T05:30:00Z","createdAt":"2026-12-10T05:30:00Z","due":true},"latestVerifiedSource":{"id":"example-id","kind":"VERIFIED_SOURCE_UPDATE","eventKind":"2026-12-10","state":"2026-12-10","availability":"2026-12-10","issuer":"Fictional revenue desk","sourceId":"example-source","sourceVersion":"2026-12-10","sourceDateText":"2026-12-10T05:30:00Z","issuedOn":"2026-12-09","observedAt":"2026-12-10T05:30:00Z","createdAt":"2026-12-10T05:30:00Z","checkedAt":"2026-12-10T05:30:00Z","timezone":"Asia/Kolkata","evidence":"DOCUMENT_PRESENTED","nextStep":{"name":"2026-12-10T05:30:00Z","walkIn":"2026-12-10T05:30:00Z","hours":"2026-12-10T05:30:00Z"}},"latestSandboxHandoff":{"id":"example-id","kind":"SANDBOX_HANDOFF","environment":"SANDBOX","status":"QUEUED","createdAt":"2026-12-10T05:30:00Z","expiresAt":"2026-12-10T05:30:00Z","receipt":{"kind":"SANDBOX_ACKNOWLEDGEMENT","receivedAt":"2026-12-10T05:30:00Z"}}}}
```

### GET `/v1/orgs/{orgId}/jobs/{jobId}`

**Read source job state**. Checks case/actor and expires stalled worker, only uploader gets transient previews. [Workers.job](apps/api/workers.ts#L55)

**Authorization** O,R. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, jobId string.

```http
GET /v1/orgs/demo/jobs/example-job HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{id: string, kind: "SOURCE_IMPORT", status: string, submittedAt: UTC ISO timestamp, sourceId: string / null, error: string / null, transientCandidates: [{fieldCode: "PARCEL" / "EXTENT" / "HOLDER" / "VILLAGE" / "RELATIONSHIP" / "ENCUMBRANCE" / "BOUNDARY", original: string (≤160), pointer: {sourceId: string, pageIndex: integer (minimum 0, maximum 14), field?: string, bounds?: [number (minimum 0, maximum 1)] (4–4 items)}}] (0–30 items)}`.

```json
{"id":"example-id","kind":"SOURCE_IMPORT","status":"DRAFT","submittedAt":"2026-12-10T05:30:00Z","sourceId":"example-source","error":"REVIEW_SOURCE","transientCandidates":[]}
```

### GET `/v1/orgs/{orgId}/packs`

**List current policy versions**. Pages typed org-local published pack pointers. [Ops.packs](apps/api/ops.ts#L85)

**Authorization** A,P,PR. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400) · path orgId string.

```http
GET /v1/orgs/demo/packs?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{id: string, version: string}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/packs`

**Stage a typed pack**. Validates policy dates and persists draft. [Ops.stagePack](apps/api/ops.ts#L47)

**Authorization** P. **Success** 201. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** INVALID_PACK_DATES, SERVER_OWNED_PACKS_ONLY, PACK_VERSION_EXISTS.

**Parameters** path orgId string · header idempotency-key string.

**Request shape** `{version: string, locality: string, validFrom: ISO date, validUntil: ISO date, sourceRef: string (≤120), lender?: {code: string, label: string (≤100), product: string (≤100), validUntil: ISO date}, allowedActions: ["ISSUE_PACKET" / "SANDBOX_QUESTION"] (1–2 items), sourceMaxDays: integer (minimum 1, maximum 730), comparableMaxDays: integer (minimum 1, maximum 730), officeRoutes?: {inherit: {kn: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}, en: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}}, sell: {kn: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}, en: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}}, borrow: {kn: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}, en: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}}}, extraEvidence?: {inherit?: ["RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE"] (0–6 items), sell?: ["RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE"] (0–6 items), borrow?: ["RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE"] (0–6 items)}, fee?: {amountPaise: string, checkedOn: ISO date, sourceRef: string (≤100)}}`.

```http
POST /v1/orgs/demo/packs HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"version":"2026-demo","locality":"ka-demo","validFrom":"2026-12-10","validUntil":"2026-12-10","sourceRef":"2026-12-10T05:30:00Z","allowedActions":["ISSUE_PACKET"],"sourceMaxDays":1,"comparableMaxDays":1}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/packs/{packId}/versions/{version}`

**Inspect staged policy**. Returns exact staged data and digest. [Ops.packDraft](apps/api/ops.ts#L92)

**Authorization** P,PR. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** path orgId string, packId string, version string.

```http
GET /v1/orgs/demo/packs/ka-demo/versions/2026-demo HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{draft: {version: string, locality: string, validFrom: ISO date, validUntil: ISO date, sourceRef: string (≤120), lender?: {code: string, label: string (≤100), product: string (≤100), validUntil: ISO date}, allowedActions: ["ISSUE_PACKET" / "SANDBOX_QUESTION"] (1–2 items), sourceMaxDays: integer (minimum 1, maximum 730), comparableMaxDays: integer (minimum 1, maximum 730), officeRoutes?: {inherit: {kn: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}, en: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}}, sell: {kn: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}, en: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}}, borrow: {kn: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}, en: {name: string (≤150), walkIn: string (≤200), hours: string (≤150)}}}, extraEvidence?: {inherit?: ["RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE"] (0–6 items), sell?: ["RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE"] (0–6 items), borrow?: ["RTC" / "MUTATION" / "RELATIONSHIP" / "DEED" / "ENCUMBRANCE" / "SKETCH" / "NOTICE" / "OFFICIAL_STATUS" / "SALE_COMPARABLE"] (0–6 items)}, fee?: {amountPaise: string, checkedOn: ISO date, sourceRef: string (≤100)}, publisher: string, checkedOn: ISO date, state: "STAGED", synthetic: boolean}, digest: string}`.

```json
{"draft":{"version":"2026-demo","locality":"ka-demo","validFrom":"2026-12-10","validUntil":"2026-12-10","sourceRef":"2026-12-10T05:30:00Z","allowedActions":["ISSUE_PACKET"],"sourceMaxDays":1,"comparableMaxDays":1,"publisher":"2026-12-10","checkedOn":"2026-12-10","state":"STAGED","synthetic":true},"digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
```

### POST `/v1/orgs/{orgId}/packs/{packId}/versions/{version}/publish`

**Independently publish policy version**. Checks publisher, digest and effective period, then promotes pointer. [Ops.publish](apps/api/ops.ts#L64)

**Authorization** PR. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** PACK_DIGEST_MISMATCH, PACK_EXPIRED, PACK_NOT_EFFECTIVE_YET, PACK_VERSION_EXISTS.

**Parameters** path orgId string, packId string, version string · header idempotency-key string.

**Request shape** `{digest: string}`.

```http
POST /v1/orgs/demo/packs/ka-demo/versions/2026-demo/publish HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### PATCH `/v1/orgs/{orgId}/members/{uid}`

**Update or revoke staff membership**. Changes another seat and rejects incompatible enrolment/scope. [Ops.updateMember](apps/api/ops.ts#L32)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** HOSTED_ENROLLMENT_DISABLED.

**Parameters** path orgId string, uid string · header idempotency-key string.

**Request shape** `{active: boolean, role?: "OPERATOR" / "REVIEWER" / "ADMIN" / "PACK_PUBLISHER" / "PACK_REVIEWER" / "MOCK_RECEIVER"}`.

```http
PATCH /v1/orgs/demo/members/example-uid HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"active":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### GET `/v1/orgs/{orgId}/audit`

**Read controlled audit metadata**. Pages redacted governance rows by case filter if provided. [Ops.audit](apps/api/ops.ts#L99)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Parameters** query limit? integer (minimum 1, maximum 50), cursor? string (≤1400), caseId? string · path orgId string.

```http
GET /v1/orgs/demo/audit?limit=5 HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
```

**Response shape** `{items: [{id: string, kind: string, actor: string, occurredAt: UTC ISO timestamp, caseId?: string, target?: string}] (0–50 items), cursor: string (≤1400) / null, readyAt: UTC ISO timestamp}`.

```json
{"items":[],"cursor":"2026-12-10T05:30:00Z","readyAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/retention/hold`

**Set reviewed legal hold**. Sets existing case hold behind current ETag. [Ops.hold](apps/api/ops.ts#L107)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** RETENTION_IN_PROGRESS.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{hold: boolean}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/retention/hold HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"hold":true}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/retention/runs`

**Plan or perform scoped working-data retention**. Checks closed version and expiry then dry-runs or resumes batched purge. [Ops.retention](apps/api/ops.ts#L125)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** HOSTED_RETENTION_DISABLED, RETENTION_DRY_RUN_REQUIRED, CASE_ALREADY_QUARANTINED, CASE_HELD_OR_OPEN, RETENTION_NOT_DUE.

**Parameters** path orgId string · header idempotency-key string.

**Request shape** `{caseId: string, mode: "DRY_RUN" / "EXECUTE", planId?: string}`.

```http
POST /v1/orgs/demo/retention/runs HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"caseId":"synthetic-04","mode":"DRY_RUN"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/retention/audit`

**Plan or perform minimized audit retention**. Checks short-lived plan and separately deletes eligible audit rows. [Ops.pruneAudit](apps/api/ops.ts#L184)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** HOSTED_RETENTION_DISABLED, RETENTION_DRY_RUN_REQUIRED.

**Parameters** path orgId string · header idempotency-key string.

**Request shape** `{mode: "DRY_RUN" / "EXECUTE", planId?: string}`.

```http
POST /v1/orgs/demo/retention/audit HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{"mode":"DRY_RUN"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/retention/backup`

**Export encrypted closed-case metadata**. Issues encrypted metadata capsule and expiration. [Ops.backup](apps/api/ops.ts#L215)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** CLOSED_REVIEW_REQUIRED, HOSTED_BACKUP_DISABLED, BACKUP_CUSTODY_UNAVAILABLE.

**Parameters** path orgId string, caseId string · header idempotency-key string.

**Request shape** `{}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/retention/backup HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
Content-Type: application/json

{}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0), capsule: string (≤3000), expiresAt: UTC ISO timestamp}`.

```json
{"id":"example-id","status":"DRAFT","capsule":"2026-12-10T05:30:00Z","expiresAt":"2026-12-10T05:30:00Z"}
```

### POST `/v1/orgs/{orgId}/cases/{caseId}/retention/restore`

**Restore approved metadata to existing closed case**. Decrypts capsule, validates scope, ETag and closed target. [Ops.restore](apps/api/ops.ts#L241)

**Authorization** A. **Success** 200. **Errors** 400, 401, 403, 404, 409, 412, 413, 415, 422, 428, 429, 500, 503.

**Handler-specific codes** INVALID_BACKUP_SCOPE, RESTORE_CASE_UNAVAILABLE, HOSTED_BACKUP_DISABLED, BACKUP_CUSTODY_UNAVAILABLE.

**Parameters** path orgId string, caseId string · header idempotency-key string, if-match string.

**Request shape** `{capsule: string (≤3000)}`.

```http
POST /v1/orgs/demo/cases/synthetic-04/retention/restore HTTP/1.1
Host: 127.0.0.1:4312
Authorization: Bearer <Firebase-ID-token>
idempotency-key: demo-write-0001
if-match: "v1"
Content-Type: application/json

{"capsule":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
```

**Response shape** `{id: string, status: string, version?: integer (minimum 1), revision?: integer (minimum 1), digest?: string, approvalId?: string, receiptKey?: string, count?: integer (minimum 0)}`.

```json
{"id":"example-id","status":"DRAFT"}
```

## F. Database architecture

Firestore is schemaless with typed contracts and application-level referential validation. Paths below use `O=orgs/{orgId}` and `C=O/cases/{caseId}`. Path document ID is the primary identifier; joins use explicit keys and owning paths, with no database foreign keys or cascades. `s` means text, `b` Boolean, `n` number, `t` UTC ISO timestamp, `d` calendar date, `?` optional. Money is integer minor units serialized as text. See the exact field enum definitions and nesting in the contract and source. [Model](packages/contracts/model.ts) · [TypeBox schemas](packages/contracts/schema.ts) · [Indexes](firestore.indexes.json)

| Path | Key and stored shape |
| --- | --- |
| `O/members/{uid}` | `uid:s,role:Role,active:b`; mutations add `updatedAt:t,updatedBy:s`. Role enum OPERATOR, REVIEWER, ADMIN, PACK_PUBLISHER, PACK_REVIEWER, MOCK_RECEIVER. |
| `C` | `id:s,assigned:s[],version:n,revision:n,stage:Stage,material:Material,createdAt:t,updatedAt:t,closedAt?:t,legalHold:b`. Stages DRAFT, EVIDENCE_REVIEW, CHECKLIST_READY, APPROVAL_PENDING, ISSUED_ADVISORY, NEEDS_SOURCE, SPECIALIST_ROUTE, CLOSED, WITHDRAWN. |
| `C/revisions/{revision}` | Numeric revision as text path; `id:s,revision:n,version:n,snapshot:Material,createdAt:t,stage:Stage,digest:s` on normal writes. Seeded legacy snapshot has fewer fields. |
| Material inline | `input:{goal,locale,locality,purpose,consentVersion,lenderCode?},packVersion:s or null,sources:Source[],facts:Fact[],comparables:Comparable[],valuationId:s or null`. |
| `C/sources/{sourceId}` | `id,kind,issuer,reference,issuedOn:d,dateText,version,pages:n,observedAt:t,checkedAt:t,assurance,custody,sha256?`. Kinds RTC, MUTATION, RELATIONSHIP, DEED, ENCUMBRANCE, SKETCH, NOTICE, OFFICIAL_STATUS, SALE_COMPARABLE. Assurance distinguishes presented, manual, verified or fixture. Custody is transient or structured. |
| `C/facts/{factId}` | `id,fieldCode,original,pointer,state,reviewer,checkedAt,reason,value?`. Pointer `{sourceId,pageIndex,field?,bounds?:[n,n,n,n]}`; value `{type:TEXT/PARCEL/AREA,canonical,unit?:ACRE}`. State confirmed, rejected, declared or unresolved. |
| `C/findings/{id}` | `id,revision,findingId,fieldCode,state,reason,blocking,sources` / typed finding projection with original source pointers and conflict or unresolved reason. [Finding types and storage](packages/domain/policy.ts) |
| `C/comparables/{id}-{revision}` | `id,sourceId,locality,landType,transactionRef,group,completedOn,considerationPaise,extent,saleKind,related,state,reason,reviewedBy?`. Visible current versions embedded in material. |
| `C/valuations/{id}` | `id,checkedAt,methodVersion,packVersion,reviewedRevision,sourceRefs,basis,environment,status`. Range adds `currency,unit,minPaise,maxPaise,count,confidence,method,sampledFrom,sampledTo`. Abstention adds `reason,nextActionCode`. |
| `C/proposals/{id}` | `id,caseId,revision,packVersion,proposer,kind,audience,questionCode,purpose,locality,expiresAt,digest,createdAt,projection?`. |
| `C/approvals/{id}` | `id,proposal,reviewer,decidedAt,decision,reason?`. Decision references same proposal ID. Rejections are durable. |
| `C/packets/{id}` | `id,contentHash,projection,approvalId,issuedAt,localReceipt:{kind,issuedAt,recordId,locale,label}`. Projection pins schema version, revision, evidence, audience, guidance and permitted value state. |
| `C/events/{id}` | `id,kind,state,createdAt,createdBy,source?,eventKind?,disposition?,timezone?,checkedAt?,reviewer?,dueAt?,label?`. Only reminders have internal due/label. Verified-source outcomes carry source and review. |
| `C/modelBudgets/{revision}`  | Revision-keyed `id,calls:n`; scoped to the provider-attempt budget. Exact collection path and run fields are enumerated in the persistence cross-reference below. |
| `O/jobs/{jobId}`, `O/runs/{runId}` | Jobs store extraction request scope, state, attempt, expiry and optional sourceId/error; runs store case revision, trace, plan, provider status and optional suggestion/timing with internal claim guard. [Durable job and run fields](apps/api/workers.ts) |
| `O/sandboxInbox/{actionId}` | `id,actionId,caseId,questionCode,locality,packVersion,expiresAt,createdAt,environment,state`. Receipt `{kind,actionId,receiptKey,receivedAt,receiver,environment,id,caseId}` under organization receipt collection. |
| Policy and help | `O/packs/{locality}` active pointer `{id,version,updatedAt?}`. Version/candidate documents carry locality, version, validFrom, validUntil, checkedOn, publisher, reviewer on published version, sourceRef, synthetic, allowedActions, sourceMaxDays, comparableMaxDays, optional lender, officeRoutes, extraEvidence and fee. `O/publicHelp/standard` stores locale-keyed primary and alternate contact, locality, version, checkedOn, validUntil and synthetic flag. |
| Governance | `O/audit` stores event/actor/timestamp/scope and bounded detail. Idempotency documents store canonical hash and prior response under a scoped key. `O/retentionRuns` holds plan IDs, case association, version, actor/time or audit type. `O/tombstones/{caseId}` holds purge gate state then minimal completion metadata. `O/backupExports` holds encrypted capsule, case ID and expiry. |
| Health | Admin probe reads `_health/ready` for store availability. No application data dependency on a seeded health row. |

Assignment and case lists use indexed fields. Inbox queries use case/state and timestamp order. Event indexes cover state and checked/due dates. `firestore.indexes.json` declares composite and single-field overrides for persisted collections. Deny-all client rules cover reads, lists and writes. Admin SDK and transaction guards therefore enforce app authorization. Material and side records coexist for snapshot fidelity and scoped reads. Fixture working and audit retention default to 30 and 90 days respectively and are configurable within authorized desk scope. Hold blocks purge. Retention is explicit/manual with a scoped dry-run and tombstone, not a TTL service. No migration runner exists. New schema generations would require backward-compatible reads or approved backfill, reindex, validation and restore. [Rules](firestore.rules) · [Firebase adapter](packages/firebase/admin.ts) · [Retention](apps/api/ops.ts)

### Stored-only records and database differences

| Path | Writer, complete stored-only fields and constraint |
| --- | --- |
| `C/modelBudgets/{revision}` | Workers writes `id:s,calls:n` per material revision. Reads and increments in the planning reservation transaction. |
| `O/jobs/{jobId}` | Workers writes `id,caseId,actor,status,createdAt,expiresAt,expectedVersion,attempts,sourceId?,error?`. Status PENDING, WORKING, COMPLETED or NEEDS_SOURCE. Candidates remain in a TTL-bound in-memory preview for the uploader. No persistent candidate blob. |
| `O/runs/{runId}` | Workers writes `id,caseId,revision,goal,state,expiresAt,steps,sourceIds,packVersion,reason,nextActionCode,provider,providerEngine?,providerSuggestion?,providerMs?,claimed?`. Provider OFF, SKIPPED, AVAILABLE, TIMEOUT, LIMITED, INVALID or UNAVAILABLE. |
| `O/sandboxReceipts/{actionId}` | Effects writes `id,caseId,kind,actionId,receiptKey,receivedAt,receiver,environment`. Path and stored linkage must agree with the task and expected receipt. |
| `O/packs/{locality}/staging/{version}` | Ops stages Pack payload without reviewer plus `state:STAGED`. Independent publish makes a distinct version document. |
| `O/idempotency/{digest}` | Core derives ID from actor, route, case scope and caller key. Stores `id,caseId?,digest,actorRole,result,createdAt`. Result carries `id,status,version?,revision?,digest?,approvalId?,receiptKey?,count?`. |
| `O/audit/{id}` | Core writes `id,kind,actor,occurredAt,caseId?,target?`. Logs never authorize action by themselves. |
| `O/retentionRuns/{id}` | Case plan `id,caseId,actor,version,mode:DRY_RUN,createdAt`; audit plan `id,type:AUDIT,createdAt`. Execute rechecks supplied plan and time. |
| `O/tombstones/{caseId}` | Working gate `id,caseId,planId,actor,startedAt,state:PURGING`. Completed `id,planId,state:PURGED,completedAt`. |
| `O/backupExports/{id}` | Metadata capsule `id,caseId,capsule,expiresAt`, timestamp 24 hours from export. Key and access live outside the record. |

The write path uses application UTC strings and bounded documents. Some seeds are deliberately older/minimal. There is no generic Firestore schemaVersion field or native server timestamp attached to all rows. The cases index uses `assigned ARRAY_CONTAINS + updatedAt ASC`. Sandbox indexes cover `state + createdAt ASC` and `caseId + createdAt DESC`. Event indexes cover `state + dueAt ASC` and `state + checkedAt DESC`. Field overrides disable indexing of large unused fields such as case material and revision snapshots.

## G. AI, machine learning and agents

The main logic is deterministic and uses no trained weights from the collected corpus. `Workers.agent` binds the trace to an authenticated case revision and checks fixture eligibility before claiming optional work. Goal, checked stock source references, current pack and missing or conflicting evidence produce a plan. A bounded retry/replan step can suggest a source check. Staff review the result before the independent proposal, approval and effect workflows. Outputs never control material facts, eligibility, numeric estimates or recipient actions.

| Adapter | Instruction and data | Output and limits |
| --- | --- | --- |
| Deterministic `guidance.ts` and `explain.ts` | Typed inputs, dated pack, localized reviewed templates and evidence readiness. | Source-linked next steps and uncertainty. No model dependency. |
| `GeminiFixtureModel.propose` | User content task `Suggest REVIEW_SOURCE or RECHECK_PACK for this fictional exercise`, goal and fixed candidate field/text snippet. Model name explicitly pinned by config. No separate system prompt in code. | JSON MIME and response schema with enum suggestion, 128 output-token limit and ≤200 returned text characters; 12-second time budget and two provider attempts per case revision. Hosted fixture only. |
| `LyzrFixtureModel.propose` | `Use these fictional fields only. Return JSON with exactly one suggestion: REVIEW_SOURCE or RECHECK_PACK.` Goal and fixed parcel/extent examples, synthetic user and random session. The deployed Studio agent's system prompt and model are unavailable. The runbook proposes an equivalent instruction, one iteration and no tools/memory. | 2,048-byte streamed envelope, ≤200-character JSON text, strict allowed suggestion, 12-second shared bound, two per revision and 1–5 per API process, default 3. Process restart resets the Lyzr process cap. The revision budget is persisted. Emulator, explicit credits opt-in and outside CI. |
| Offline OCR | Bundled Tesseract language models plus Poppler text and regex-backed field extraction. Models are stock assets. | Candidate, page pointer and source. Human input establishes fact status. No calibrated OCR confidence or real-world ground-truth claim. |
| Quantum lab | Synthetic queues and exact optimization objective with QUBO/Ising equivalence. Local Aer compares sampling; QpiAI/IBM were gated. | Research output only. Reference optimum utility 13, objective −13, penalty 27 and stable tie-break. |

Malformed, timed out, unavailable, limited and disabled provider responses fall back to the deterministic checklist. No unstructured provider answer is displayed. Models see fixed fictional bytes, no case identifiers, originals or legal corpus. No native multi-agent communication, vector store, fine-tuning pipeline, prompt injection evaluator or live AI performance score. Optional provider charges are zero in the verified demo because no live calls were sent. Hosted use depends on selected model's per-token input/output rates, actual quota and project terms; request limit is not an external billing guarantee. Lyzr balance and live workspace plan were not verified. [Worker prompts](apps/api/workers.ts) · [Lyzr adapter](apps/api/lyzr.ts) · [Gemini pricing](https://aistudio.google.com/docs/pricing)

## H. Integrations and configuration

| Integration | Method, operational dependence and fallback |
| --- | --- |
| Firebase Auth/Firestore | Server Admin SDK. Real verification requires named project and ADC plus provisioned accounts and verified token audience. Emulator demo uses loopback and no ADC. If authority is unavailable, case writes and effects fail closed and the offline-help CLI remains available. Cloud costs hinge on accepted location, reads including indexes/transactions, writes, deletions, storage and egress; quota does not establish production capacity. [Firestore quotas](https://firebase.google.com/docs/firestore/quotas) |
| Tesseract, Poppler, Sharp | Local installed executables and packaged models, memory and CPU driven. Manual attestation and source re-supply available. No paid OCR service. |
| Chromium/Edge | Playwright Core local renderer, OS security and local font. JSON packet persists even if render is unavailable. Physical printing costs and needs separate custody. |
| Gemini and Lyzr | Fixed HTTPS endpoints, secrets in headers, redirects blocked. Optional synthetic only. Workspace usage, spend and retention policies need owner verification. No Lyzr deployment, purchased-domain integration or use of the user's stated credits was verified. |
| Government sources | Read-only collector for allowlisted official URLs, follows collection policy and persists indexed source provenance. The URL catalog and curated legal notes are checked in. Runtime uses a local ignored extraction manifest and index, which are absent from a fresh checkout. Collection and indexing gaps remain visible. No user parcel scraping, authentication bypass or live connector. |
| Mock office and lab | Mock client calls private REST with a separate seat. CPU/Aer local by default. Cloud lab adapters demand explicit synthetic-zero-cost approval and quota checks; provider calls remain unverified. |
| Planned ports | `JurisdictionConnector`, `LenderDirectory`, `AuthorizedEffectPort`, `AgreedNotifications` are TypeScript interfaces with no live implementation connected to the app. |

| Concern | Environment names |
| --- | --- |
| Mode, network and project | `LIRA_MODE`, `LIRA_HOST`, `LIRA_PORT`, `FIREBASE_PROJECT_ID`, `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `LIRA_APPROVED_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_WEB_API_KEY`, `LIRA_HOST_ALLOWLIST`, `LIRA_ORIGIN_ALLOWLIST`. |
| Permission and custody | `LIRA_APPROVED_DESK_CONFIG`, `LIRA_CURSOR_SECRET`, `LIRA_BACKUP_SECRET`, `LIRA_TEMP_ROOT`, `LIRA_CHROMIUM_PATH`, `LIRA_POPPLER_DIR`, `LIRA_TESSERACT_PATH`, `TESSDATA_PREFIX`. |
| Independent controls | `ENABLE_RAW_UPLOADS`, `ENABLE_REPORT_RELEASE`, `ENABLE_VALUATION_NUMBERS`, `ENABLE_SANDBOX`, `ENABLE_REAL_CONNECTORS`, `ENABLE_PAID_INTEGRATIONS`. The last two cause config failure when enabled. CI blocks cloud API modes. |
| Gemini | `ENABLE_GEMINI_FIXTURES`, `LIRA_GEMINI_APPROVED_FREE_TIER`, `GEMINI_API_KEY`, `GEMINI_MODEL`. |
| Lyzr | `ENABLE_LYZR_FIXTURES`, `LIRA_LYZR_CREDITS_APPROVED`, `LIRA_LYZR_AGENT_ID`, `LIRA_LYZR_API_KEY`, `LIRA_LYZR_MAX_CALLS`. |
| CLI and diagnostics | `LIRA_API_URL`, `LIRA_ORG`, `LIRA_DEMO_SEAT`, `LIRA_STAFF_ID_TOKEN`, `LIRA_RECEIVER_ID_TOKEN`, `LIRA_SHOW_REQUEST_LOGS`. System `PATH`, `LOCALAPPDATA` and `WINDIR` can affect local tool discovery. |
| Lab | `ENABLE_QPIAI_LAB`, `ENABLE_IBM_LAB`, `LIRA_LAB_CLOUD_APPROVAL`, `QPIAI_API_KEY`, `QPI_API_KEY`, `QPIAI_BACKEND`, `IBM_QUANTUM_API_KEY`, `IBM_QUANTUM_INSTANCE_CRN`. |

Config rejects unexpected project/endpoint overrides such as `FIRESTORE_HOST`, `GCLOUD_PROJECT`, `GOOGLE_CLOUD_PROJECT`, `CLOUDSDK_API_ENDPOINT_OVERRIDES_FIRESTORE`, `FIREBASE_CONFIG` and `GOOGLE_CLOUD_QUOTA_PROJECT`. Authorized desk JSON is separate and contains `projectId,orgId,packDiscriminator,reference,reviewedBy,validUntil,retainWorkingDays,retainAuditDays,localCustodyApproved,documentEgressBlocked,publicHelp`. Start-up validation checks the shape and flags; an approver must verify the factual claims. [Example env](.env.example) · [Config](apps/api/config.ts) · [Runbook](docs/runbook.md)

## I. Security, privacy and compliance

| Area | Implemented control and evidence | Remaining assurance |
| --- | --- | --- |
| Identity | Firebase Admin validates the token with revocation checks. The adapter requires verified email, password sign-in, the configured project audience and a bounded UID. Private service methods then verify membership. Independent receiver and approval seat separation. Rules deny browser/direct Firestore clients. | No resident onboarding, self-service identity recovery, federation/MFA rollout or real staff IAM review. Admin SDK service identity needs least privilege in the actual environment. |
| Authorization | Tenant and case assignment, role guards, separate publisher/reviewer and operator/reviewer, limited audience projection, version and expiry checks even when replaying. Hidden results for inaccessible objects. | Seek independent tests with multiple real desks and governance of delegated access. |
| Integrity | Stable request hash, expiry/scoped HMAC cursors, snapshot/content hashes, exact review digest, receipt bindings and Firestore transaction checks. | Key rotation, independent audit log export and tamper-evidence outside the same admin trust domain. |
| Extraction and response isolation | Hosted raw rejected early, signatures and tool limits, no-store/nosniff, allowlisted host/origin, safe JSON schemas, escaped local print projection and no remote print asset requests. | Physical print and OS sandbox, ACL, egress and process supervision need verified installation. The TypeBox schema cannot certify that a free-text issuer or original field contains only appropriate data. Model or command sandboxes are not deployment warranties. |
| Logging and public privacy | Redacted request logging and minimal structured audit. Public help bypasses normal case workflow and logs. No tracking workflow. | Reverse proxy and OS logs can still observe network clients. General public endpoints have no private actor rate cap. Ingress abuse controls and privacy-preserving operational telemetry are missing. |
| Encryption and transport | Scoped AES-GCM metadata backup, cloud profiles require explicit scope inputs, hosted origins require HTTPS strings. | TLS is infrastructure responsibility. Key custody and separation, backups and deletion require real controls. Round-trip backup test covers a metadata capsule only. |
| Regulatory and duty of care | Advisory limit, explicit purpose/consent version, assigned staff, neutral routes, no live autonomous legal filing, and typed unknown data. | Establish applicable DPDP obligations/commencement, processing purpose and notice, grievance/contact, deletion, breach response, retention and user rights with responsible host and legal reviewers. No compliance certification. [MeitY DPDP Rules](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa) |
| Dependency and operational risks | Prior runtime dependency audit reported zero findings; full dev-tool audit reported 21, including one high-severity archive transitive issue. This audit's fresh execution covered source checks and tests. | Run current audits, isolate emulators, remediate by validated lockfile updates. No pentest or production security assessment. [Saved verification report](docs/test-report.md) |

## J. Complete project file structure

All 93 tracked files at the audited commit. Generated local evidence under artifacts, node_modules, dist, logs and local env files are excluded. The new audit file is an untracked deliverable at the audit baseline.

```text
backend/
├── .env.example
├── .firebaserc
├── .github/
│   └── workflows/
│       └── backend.yml
├── .gitignore
├── .node-version
├── .npmrc
├── .nvmrc
├── README.md
├── apps/
│   ├── api/
│   │   ├── app.ts
│   │   ├── cases.ts
│   │   ├── config.ts
│   │   ├── core.ts
│   │   ├── effects.ts
│   │   ├── integrity.ts
│   │   ├── lyzr.ts
│   │   ├── main.ts
│   │   ├── ops.ts
│   │   ├── package.json
│   │   └── workers.ts
│   ├── desk-cli/
│   │   ├── client.ts
│   │   ├── main.ts
│   │   ├── package.json
│   │   └── story.ts
│   └── mock-office/
│       ├── main.ts
│       └── package.json
├── docs/
│   ├── case-studies.md
│   ├── runbook.md
│   └── test-report.md
├── eslint.config.js
├── experiments/
│   └── quantum/
│       ├── lab.py
│       ├── providers.py
│       ├── requirements-aer.txt
│       ├── requirements-ibm.txt
│       ├── requirements-qpiai.txt
│       └── test_lab.py
├── firebase.json
├── firestore.indexes.json
├── firestore.rules
├── fixtures/
│   ├── assets/
│   │   └── kannada-mutation-scan.png
│   ├── corpus.ts
│   ├── locate-inform-benchmark.ts
│   ├── official-source-benchmark.ts
│   ├── pdf.ts
│   ├── photo.ts
│   └── seed.ts
├── output/
│   └── pdf/
│       └── lira-case-study-brief.pdf
├── package-lock.json
├── package.json
├── packages/
│   ├── contracts/
│   │   ├── errors.ts
│   │   ├── model.ts
│   │   ├── openapi.json
│   │   ├── package.json
│   │   └── schema.ts
│   ├── domain/
│   │   ├── exact.ts
│   │   ├── explain.ts
│   │   ├── guidance.ts
│   │   ├── package.json
│   │   ├── policy.ts
│   │   ├── ports.ts
│   │   └── valuation.ts
│   ├── evidence/
│   │   ├── importer.ts
│   │   ├── package.json
│   │   ├── parse-worker.ts
│   │   ├── process.ts
│   │   └── tessdata/
│   │       ├── LICENSE
│   │       ├── eng.traineddata
│   │       └── kan.traineddata
│   ├── firebase/
│   │   ├── admin.ts
│   │   ├── package.json
│   │   └── store.ts
│   └── reporting/
│       ├── assets/
│       │   ├── NotoSansKannada.ttf
│       │   └── OFL.txt
│       ├── package.json
│       └── print.ts
├── packs/
│   ├── india-directory.ts
│   ├── india-land-law.ts
│   ├── karnataka.ts
│   ├── south-india-corpus.ts
│   └── south-india-sources.json
├── scripts/
│   ├── benchmark-alert.ts
│   ├── benchmark-locate-inform.ts
│   ├── benchmark-official-sources.ts
│   ├── benchmark-record.ts
│   ├── collect-south-india.py
│   ├── emulators.mjs
│   ├── openapi.ts
│   └── scenario.mjs
├── tests/
│   ├── api.test.ts
│   ├── e2e.test.ts
│   ├── integration.test.ts
│   ├── rules.test.ts
│   └── unit.test.ts
└── tsconfig.json
```

| File | Purpose and interaction |
| --- | --- |
| [.env.example](.env.example) | Config template and feature flags |
| [.firebaserc](.firebaserc) | Emulator Firebase alias |
| [.github/workflows/backend.yml](.github/workflows/backend.yml) | Ubuntu verifier and tool setup |
| [.gitignore](.gitignore) | Excludes local data, configurations, generated outputs and credentials |
| [.node-version](.node-version) | CI Node version |
| [.npmrc](.npmrc) | npm install settings |
| [.nvmrc](.nvmrc) | Local Node version |
| [README.md](README.md) | Installation, local flow and demo commands |
| [apps/api/app.ts](apps/api/app.ts) | buildApp composition, HTTP hooks, errors, schemas, route handlers |
| [apps/api/cases.ts](apps/api/cases.ts) | Cases material, provenance, valuation and timeline service |
| [apps/api/config.ts](apps/api/config.ts) | loadConfig validates profiles, toggles, host and provider boundaries |
| [apps/api/core.ts](apps/api/core.ts) | Core membership, case scope, transaction/replay, revision, audit and cursor pages |
| [apps/api/effects.ts](apps/api/effects.ts) | Effects validates proposals, decisions, packets and receipts |
| [apps/api/integrity.ts](apps/api/integrity.ts) | Canonical hashing, Cursor and Firestore projection cleanup |
| [apps/api/lyzr.ts](apps/api/lyzr.ts) | LyzrFixtureModel scoped hosted inference adapter |
| [apps/api/main.ts](apps/api/main.ts) | Startup, dependency wiring and graceful service shutdown |
| [apps/api/ops.ts](apps/api/ops.ts) | Ops policy, membership, audit and retention use cases |
| [apps/api/package.json](apps/api/package.json) | Workspace manifest for this application or shared package |
| [apps/api/workers.ts](apps/api/workers.ts) | Workers persists bounded OCR and advisory jobs, and GeminiFixtureModel wraps optional synthetic inference |
| [apps/desk-cli/client.ts](apps/desk-cli/client.ts) | Authenticated REST client, emulator/real auth exchange and replay headers |
| [apps/desk-cli/main.ts](apps/desk-cli/main.ts) | CLI entry point for story, readback, plan and offline help |
| [apps/desk-cli/package.json](apps/desk-cli/package.json) | Workspace manifest for this application or shared package |
| [apps/desk-cli/story.ts](apps/desk-cli/story.ts) | Three journeys, artifact capture, receiver and replay assertions |
| [apps/mock-office/main.ts](apps/mock-office/main.ts) | Independent authenticated inbox/ack client |
| [apps/mock-office/package.json](apps/mock-office/package.json) | Workspace manifest for this application or shared package |
| [docs/case-studies.md](docs/case-studies.md) | External product cases and changes mapped to LiRA |
| [docs/runbook.md](docs/runbook.md) | Operational profiles, custody, recovery, providers and rollout |
| [docs/test-report.md](docs/test-report.md) | Retained local verification and benchmark comparison |
| [eslint.config.js](eslint.config.js) | TypeScript lint configuration |
| [experiments/quantum/lab.py](experiments/quantum/lab.py) | Queue generation, QUBO/Ising, exact CPU and optional Aer runner |
| [experiments/quantum/providers.py](experiments/quantum/providers.py) | QpiAI and IBM entitlement and execution adapters |
| [experiments/quantum/requirements-aer.txt](experiments/quantum/requirements-aer.txt) | Pinned independent quantum experiment dependency set for aer |
| [experiments/quantum/requirements-ibm.txt](experiments/quantum/requirements-ibm.txt) | Pinned independent quantum experiment dependency set for ibm |
| [experiments/quantum/requirements-qpiai.txt](experiments/quantum/requirements-qpiai.txt) | Pinned independent quantum experiment dependency set for qpiai |
| [experiments/quantum/test_lab.py](experiments/quantum/test_lab.py) | Objective equivalence, sample and quota gate tests |
| [firebase.json](firebase.json) | Emulator/rules/index configuration |
| [firestore.indexes.json](firestore.indexes.json) | Firestore index definitions and field exclusions |
| [firestore.rules](firestore.rules) | Deny all direct SDK data access |
| [fixtures/assets/kannada-mutation-scan.png](fixtures/assets/kannada-mutation-scan.png) | Synthetic Kannada test scan |
| [fixtures/corpus.ts](fixtures/corpus.ts) | Stock source examples and field pointers |
| [fixtures/locate-inform-benchmark.ts](fixtures/locate-inform-benchmark.ts) | Fixed simulation corpus and expected outcomes |
| [fixtures/official-source-benchmark.ts](fixtures/official-source-benchmark.ts) | Official-source query and status expected results |
| [fixtures/pdf.ts](fixtures/pdf.ts) | Synthetic document generator |
| [fixtures/photo.ts](fixtures/photo.ts) | Synthetic photo variants for OCR |
| [fixtures/seed.ts](fixtures/seed.ts) | Users, synthetic cases, packs and baseline material with roles |
| [output/pdf/lira-case-study-brief.pdf](output/pdf/lira-case-study-brief.pdf) | Published case study one-page note |
| [package-lock.json](package-lock.json) | Resolved dependency versions/integrity |
| [package.json](package.json) | Root workspace, dependencies and runnable tasks |
| [packages/contracts/errors.ts](packages/contracts/errors.ts) | Stable typed faults and HTTP mappings |
| [packages/contracts/model.ts](packages/contracts/model.ts) | Shared domain DTOs and enums |
| [packages/contracts/openapi.json](packages/contracts/openapi.json) | Generated OpenAPI contract |
| [packages/contracts/package.json](packages/contracts/package.json) | Workspace manifest for this application or shared package |
| [packages/contracts/schema.ts](packages/contracts/schema.ts) | TypeBox validation and JSON responses |
| [packages/domain/exact.ts](packages/domain/exact.ts) | Digit/unit normalization and exact rational arithmetic |
| [packages/domain/explain.ts](packages/domain/explain.ts) | Localized projection, public assistance and applicant packet |
| [packages/domain/guidance.ts](packages/domain/guidance.ts) | Bilingual next questions and typed workflow explanation |
| [packages/domain/package.json](packages/domain/package.json) | Workspace manifest for this application or shared package |
| [packages/domain/policy.ts](packages/domain/policy.ts) | Dates, source pointers, review states, findings and checklist |
| [packages/domain/ports.ts](packages/domain/ports.ts) | Optional provider and future integration interfaces |
| [packages/domain/valuation.ts](packages/domain/valuation.ts) | Comparable filters, percentiles, INR and abstention |
| [packages/evidence/importer.ts](packages/evidence/importer.ts) | LocalExtractor, media sniffing, Poppler/Tesseract orchestration |
| [packages/evidence/package.json](packages/evidence/package.json) | Workspace manifest for this application or shared package |
| [packages/evidence/parse-worker.ts](packages/evidence/parse-worker.ts) | Isolated process entry point for extraction |
| [packages/evidence/process.ts](packages/evidence/process.ts) | Executable launch, streaming, process deadlines |
| [packages/evidence/tessdata/LICENSE](packages/evidence/tessdata/LICENSE) | Bundled Tesseract model licence |
| [packages/evidence/tessdata/eng.traineddata](packages/evidence/tessdata/eng.traineddata) | Official fast English OCR model |
| [packages/evidence/tessdata/kan.traineddata](packages/evidence/tessdata/kan.traineddata) | Official fast Kannada OCR model |
| [packages/firebase/admin.ts](packages/firebase/admin.ts) | Firebase Auth and mapping native Firestore transactions/queries |
| [packages/firebase/package.json](packages/firebase/package.json) | Workspace manifest for this application or shared package |
| [packages/firebase/store.ts](packages/firebase/store.ts) | Store/Transaction interfaces and in-memory test double |
| [packages/reporting/assets/NotoSansKannada.ttf](packages/reporting/assets/NotoSansKannada.ttf) | Bundled Kannada font |
| [packages/reporting/assets/OFL.txt](packages/reporting/assets/OFL.txt) | Font licence |
| [packages/reporting/package.json](packages/reporting/package.json) | Workspace manifest for this application or shared package |
| [packages/reporting/print.ts](packages/reporting/print.ts) | ChromiumPrinter and safe local A4 render |
| [packs/india-directory.ts](packs/india-directory.ts) | 36-state/UT official discovery directory |
| [packs/india-land-law.ts](packs/india-land-law.ts) | Curated jurisdiction/goal legal reference notes |
| [packs/karnataka.ts](packs/karnataka.ts) | Fictional pack, public help and localized labels |
| [packs/south-india-corpus.ts](packs/south-india-corpus.ts) | Official text retrieval and bounded citation ranking |
| [packs/south-india-sources.json](packs/south-india-sources.json) | Official URL catalog and source categories. The generated manifest and texts live in ignored artifacts |
| [scripts/benchmark-alert.ts](scripts/benchmark-alert.ts) | Thirty fixed reminder/source/sandbox regressions |
| [scripts/benchmark-locate-inform.ts](scripts/benchmark-locate-inform.ts) | One hundred extraction/guidance/valuation checks |
| [scripts/benchmark-official-sources.ts](scripts/benchmark-official-sources.ts) | Official source availability and citation benchmark |
| [scripts/benchmark-record.ts](scripts/benchmark-record.ts) | Decision, history, PDF and tamper simulation benchmarks |
| [scripts/collect-south-india.py](scripts/collect-south-india.py) | Official-source allowlisted collection and indexing job |
| [scripts/emulators.mjs](scripts/emulators.mjs) | Start suite, rules/integration/E2E, seed, replay wrappers |
| [scripts/openapi.ts](scripts/openapi.ts) | Generate checked-in OpenAPI from Fastify |
| [scripts/scenario.mjs](scripts/scenario.mjs) | Emulator suite scenario launcher |
| [tests/api.test.ts](tests/api.test.ts) | HTTP contract, auth, request, discovery and provider fallback tests |
| [tests/e2e.test.ts](tests/e2e.test.ts) | Actual emulator, CLI, PDF/OCR and restart journeys |
| [tests/integration.test.ts](tests/integration.test.ts) | Firestore/Auth concurrency, lifecycle, permissions and alert tests |
| [tests/rules.test.ts](tests/rules.test.ts) | Direct Firestore client permissions |
| [tests/unit.test.ts](tests/unit.test.ts) | Arithmetic, policy, rendering/provider seams and integrity boundaries |
| [tsconfig.json](tsconfig.json) | Strict TypeScript build configuration |

### Source entry points and responsibilities

The HTTP entry point `buildApp` creates `Core`, `Cases`, `Effects`, `Workers` and `Ops`. Section E links each handler. `Core.member` validates seats, `scoped` checks assignment, `write` wraps read/commit/replay, `saveRevision` persists material and `page` delegates to the signed `Cursor`. `FirestoreStore` adapts native Admin transactions and indexed queries. `MemoryStore` implements the same interface for tests and the simulation harness.

`LocalExtractor.extract` delegates to local Poppler/Tesseract and uses parsing helpers for candidate pointers. `reviewFact`, `findings` and `checklist` use exact domain values. `packetProjection` produces a locale and audience bound print projection for the effect service and `ChromiumPrinter`. The independent receiver and desk interact via the same authenticated REST contract. Provider adapters implement `SyntheticModel`. Quantum provider code stays in Python and imports no application package.

## K. Testing and quality assurance

| Evidence | Result and coverage boundary |
| --- | --- |
| Fresh audit, current working directory | `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test` (18), `npm run test:rules` (1), `npm run test:integration` (9 reported, eight scenario subtests plus suite), `npm run test:e2e` (4, 118 ms p95 across 18 warm reads), `npm run lab:test` (4), and the independent OpenAPI validator passed. The four local benchmark reruns passed 156/156, 100/100, 28/28 and 30/30. The API reference's 88 illustrative JSON examples passed schema validation. No live cloud calls. |
| GitHub Actions at audited SHA | Checkout, tool installation, lint, typecheck, unit/API, Rules and integration passed. `npm run test:e2e` failed; compiled build, OpenAPI drift check and lab were skipped on that hosted run. Public annotations report exit code 1 without the assertion. Access to the detailed job log returned HTTP 403. Local E2E passed at the same source baseline. Root cause remains unverified. [Workflow run](https://github.com/likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA/actions/runs/48455660455) |
| Retained local Auth/Firestore | Rules deny public/signed-in direct access. Latest retained record reports nine integration checks and four end-to-end checks. Browser portability and physical devices are outside those checks. Evidence dates and report sets differ. |
| Demo and replay | 30 synthetic cases, three printed A4 packets, source/alert trace and sandbox recovery from imported emulator export. Prior clean local 4/4 E2E included drop-response and restart. |
| Official government-source retrieval | 106/156 → 155/156 → 156/156. Final includes 34 source status, 74 citation-rank, 36 absent phrase and 12 unrelated checks. This measures retrieval and provenance on a tuned snapshot. |
| Locate/Inform | 89/100 → 97/100 → 100/100 fixed synthetic scenarios. PDF 12, OCR 10, exact comparison 20, review 8, bilingual guidance 36, range/abstention 14. |
| Record | 25/28 → 27/28 → 28/28 fixed scenarios, including digest/receipt drift and an in-render mutation. |
| Alert | 26/30 → 29/30 → 30/30 fixed scenarios, covering reminders, reviewed source input, stale queue and corrupt receipt handling. |
| Timing | Saved warm p95 133 ms across 18 assigned local reads. OCR fast vs best reported medians 386/578 ms on six controlled scans. Hosted load, cold-start, multi-tenant contention, varied real OCR and mobile p95 remain unmeasured. |
| Lab | Four Python unit tests, ten CPU queues and ten local Aer comparisons in retained report. No live Gemini, Lyzr, QpiAI or IBM unit of usage. Lyzr tests mock fetch. |

Fixtures and expected outcomes reused in iteration are regression evidence, not held-out accuracy. Local logs `artifacts/verification/` and `artifacts/demo/verification/`, per-case reports `artifacts/benchmark/` and printed demo outputs are ignored generated artifacts. The repository contains the reproducible commands and the [verification report](docs/test-report.md). Unmeasured areas include authentic parcel outcomes, native-language and disability/access groups, physical safety, OS egress proof, device/browser matrix, real lender products, independent appraisal, recovery objectives, actual billing and partner uptime. Section M traces T01–T23 individually.

## L. Deployment and installation

Install Node 24.19.0, npm 11.17.0, Java compatible with Firebase Emulators (local verified Java 25), Poppler, Tesseract 5 and Chromium/Edge. Optional lab requires Python. Use an isolated local checkout with emulator ports free. Configure executables through PATH or the documented env names. For Windows and Linux differences, see `README.md`, runbook and CI itself.

```powershell
npm ci
npm run lint
npm run typecheck
npm run test
npm run test:rules
npm run test:integration
npm run test:e2e
npm run build
npm run demo:all
npm run demo:replay
npm run test:official-sources -- final
npm run test:locate-inform -- final
npm run test:record -- final
npm run test:alert -- final
npm run lab:test
npm run lab
```

`demo:all` runs a credential-free emulator story and the independent receiver. For an interactive desk session follow the README seed and emulator commands, copy `.env.example` to ignored `.env`, run `npm run dev` and use `npm run desk -- --help`. Build uses `npm run build` then `npm start`. `openapi:generate` rebuilds the checked-in contract. To create the ignored local text index from a fresh clone, use `python scripts/collect-south-india.py` with Poppler on PATH and optionally `--ocr` pointing to Tesseract. The saved 156-case expected results require the matching collected snapshot. New collection outcomes can legitimately differ with official availability and crawling policy. Keep secret-bearing configuration and artifacts outside published content.

| Mode | Actual deployment status |
| --- | --- |
| EMULATOR | Reproducible locally. Use demo-lira and loopback only with stock fictional cases. |
| HOSTED_FIXTURE | Guarded code profile exists. Needs separate approved project, explicit HTTPS ingress, Firebase deployment and IAM, fixture provisioning and rate controls. No hosted endpoint verified. |
| AUTHORIZED_DESK | Loopback and named host/config profile exists, with cloud authority for allowed metadata. Requires confirmed legal/organizational authority, ACL/egress policy, approved packs and custody audit before real input. Live numeric output and sandbox are disabled for this profile. |
| LAB | Independent local CPU baseline and optional Aer. Named external cloud providers require quota evidence and approval; outside API deploy. |

The GitHub workflow is verification only. No container, infrastructure-as-code, named cloud tenancy, custom-domain/TLS setup, rollout automation or frontend exists in this checkout. Linux E2E gate is open. [README](README.md) · [Operations runbook](docs/runbook.md) · [CI](.github/workflows/backend.yml)

## M. Original PRD vs current implementation

Rows consolidate overlapping requirements across the Backend Build PRD §§2–7, Backend PRD §§1–13 and Complete Project PRD §§1–8. Each feature is scored once. T checks are a separate acceptance ledger. Fully implemented refers to the stated target of the row. Fictional and simulated functionality is identified even when fiction is the intended demo mode. A modified route can satisfy the underlying expected capability.

| Module / ID | Original requirement | Current implementation | Status | Evidence | Remaining work |
| --- | --- | --- | --- | --- | --- |
| Locate / L01 | Choose goal, locale, locality, dated pack and purpose | Three goals and two locales, purpose and consent version, questions-only on stale/absent pack | Fully implemented and verified | T01/T05 | Approve real locality packs |
| Locate / L02 | Bounded local photo/PDF, issuer/date/page, fixtures/manual intake and remote rejection | Local parser and attested alternatives, hosted pre-parse denial | Fully implemented and verified | T03/B04 | Verify local custody and more forms |
| Locate / L03 | Propose page/crop-linked source candidates for human confirmation | Typed source pointer and states, optional crop bounds, reviewer for critical fields | Fully implemented and verified | T04 | Add document review UI and broaden field extraction |
| Locate / L04 | Normalize exact units and significant survey suffixes while preserving readings | Rational units and exact parcel comparison | Fully implemented and verified | T02, 100 scenarios | Validate rare local forms |
| Locate / J-INH | Preserve holder and claimed relationship separately, ask about mutation, relationship, disputed instruments | Fictional inheritance path with evidence gaps and revenue next question | Implemented using mock or simulated data | T01, Day 2 | Approve real local inheritance pack |
| Locate / J-SELL | Compare RTC/deed/EC/sketch, survey conflict and no-result uncertainty | Typed source kinds and conflicting/unavailable evidence, survey referral | Implemented using mock or simulated data | T01/Day 2 | Validate real forms and local office routes |
| Locate / J-BORROW | Use verified lender branch/product or generic fallback | Fictional lender pack and generic enquiry | Implemented using mock or simulated data | T01/T15 | Approve named products and official requirements |
| Inform / I01 | Kannada/English readback, repeat, pause, no-phone, audio/manual and teach-back | Structured bilingual instructions, CLI and A4. Human teach-back measurement and audio/client controls pending | Partially implemented | T12/T13 (software) | Build client and measure native comprehension |
| Inform / I02 | Reason, source, uncertainty and next step with fact/claim/outcome separation | Typed localized checklist and explanation | Fully implemented and verified | Day 2 and T02/T05 | Native and procedure review per pack |
| Inform / I03 | Identical anonymous independent walk-in and alternate across outputs without participant tracking | Generic case-invariant dated route and fallback, no referral endpoint | Fully implemented and verified | T11 | Confirm provider and venue independence |
| Inform / INFORM-FAIRNESS | Do not differentiate legal treatment by age, status, season or ability to pay | Core policy has no pricing/demographic condition | Implemented but not tested live or independently | Schemas and deterministic code | Independent service outcome review |
| Record / R01 | Immutable material revision, discrepancy review and three readiness paths | Snapshot, ETag, guarded readiness and history | Fully implemented and verified | T01/T06 | Validate long-lived history capacity |
| Record / R02 | Reviewed source-linked A4 pack, audience projection and local receipt | Bound snapshot and A4 rendering with redaction and integrity checks | Fully implemented and verified | T17/T19, 28 scenarios | Physical print and assistive use |
| Record / R03 | Dated indicative eligible comparable range with count and confidence, else abstain | Exact fictional range and typed abstention; live numbers blocked | Implemented using mock or simulated data | V01–V04/T15 | Held-out real valuation and approval |
| Record / R03-BASIS | Separate published guidance value, LiRA reference and qualified appraisal | LiRA fixture range is labelled; separate verified guidance-value and signed appraisal workflows absent | Partially implemented | Domain model and print | Add approved data and separate display |
| Record / R04 | Independent human-approved sandbox action, unique recovery | Exact digest, reviewer, expiry, atomic enqueue/ack and retry | Implemented using mock or simulated data | T07–T09, final Alert | Keep effect sandbox isolated |
| Record / SAFE-AUTHORITY | Keep title, credit, consent and outcome with authorized decision makers | Policy and response types provide advice only; no filings, payments, title or lending decision | Fully implemented and verified | Effect allowlist and T17 | Validate user understanding |
| Record / GEO-ORIENT | Show GPS/map thumbnails for orientation only | No map/cadastral/GPS client surface | Not implemented | No module or API | Optional client orientation with verified boundaries |
| Alert / A01 | Source-backed notice, request and official status with issuer and exact dates | Staged cited source reviewed independently; separate original and checked time | Implemented using mock or simulated data | T16, final Alert | Real authorized intake and verification training |
| Alert / A02 | Internal reminders and history at sign-in/open/refresh without outbound dependence | API/CLI on open/refresh, bounded summary and no notifications | Fully implemented and verified | Day 4/T17 | Future client integration |
| Alert / A03 | Approved verification and alternate when stale/unavailable | Roles, disposition, source age, pack and generic contact fallback; active contact/connector absent | Partially implemented | T05/T16, runbook | Review real authority and stale path |
| Governance / G01 | Independently reviewed valid procedure, authority, lender and fee | Stage, digest, publish, current pointer; synthetic lender/office terms | Partially implemented | Pack integration and ops | Qualify real publisher/reviewer and all source terms |
| Governance / G02 | Scope, custodied data, retention, withdrawal, backup and audited handoffs | Case scope, roles, transient files, AES-GCM capsule, hold and purge; OS and legal controls external | Partially implemented | T10/T18/T22 | Review controls with named host |
| Governance / G03-PORT | Disable live outgoing adapters and define future connector/lender/effect/notifications contracts | Typed disabled ports and fail-closed flags | Fully implemented and verified | T14/B12 | Retain disabled defaults |
| Governance / G03-EXPAND | Support more localities, named lenders and optional notifications on separate approvals | Read-only public India directory, no approved local expansion or delivery | Not implemented | Ports and scope inventory | Authorize each institution and recipient |
| Governance / AUTH-STAFF | Verified token, roles, assigned scope, denied client rules, no self-grant | Firebase token and seat guard, rechecks and deny-all Rules | Fully implemented and verified | T10/B01/B02 | Provision actual IAM/MFA and recovery |
| Governance / FIXTURE-HOST | Hosted fixture mode, raw disabled before parse, approved project and budget | Guarded mode exists, no verified hosted deployment | Partially implemented | B04/B12 | Provision and exercise named fixture host |
| Governance / AUTH-DESK | Authorized loopback local custody and cloud metadata only | Configured mode and guarded scope; no exercised approved desk | Partially implemented | Config and runbook | Named operator, legal basis, verified environment |
| Governance / PUBLIC-PRIVACY | No applicant-visible proof of independent support, public consent-free route and physical confidentiality | App excludes linkage and standard logs; physical route and access evidence unavailable | Partially implemented | T11/T22 | Venue and device review |
| Governance / OP-RECOVERY | Safe manual route in 15 minutes, recovery within one business day, RPO 24h | Limited capsule and offline help; no operational recovery data | Partially implemented | T14/T18 | Full restore and field drills |
| Governance / QUOTA | Under 60% normal quota, pause before 80%, measurements and degraded access | Bounded pages/provider/work limits and fail-closed handling; actual usage alarms absent | Partially implemented | T14/T21 | Live usage dashboards and policies |
| Governance / LOGGING | Sanitized events, telemetry and incident response | Redacted route logs and audit, no central monitor/exercised incident path | Partially implemented | B15 and runbook | Test incident response and metrics |
| Governance / FEES | Published official costs kept separate, unknown fees ask office, no resident LiRA charges | Typed fee and generic fallback, no resident billing module | Partially implemented | Guidance and Pack | Verify official sources and product presentation |
| Access / CLIENT | Welcome, assisted selection, source workspace, readback, approval, report, timeline and receiver view | CLI and contracts fit some workflows. Browser flows absent | Partially implemented | Desk story and OpenAPI | Build accessible client |
| Access / AUDIO | Reviewed optional audio assets, static repeat/pause and staff read-back | Structured/manual readback. Native audio and asset refs absent | Partially implemented | Explain and CLI | Record approved audio, test voice UX |
| Access / OFFLINE | Dated accessible offline guidance, no offline authority commits | Offline-help CLI and cloud-write failure gating, no browser offline cache | Partially implemented | T14 | Add dated accessible client fallback |
| Access / A11Y | Budget Android, screen reader, keyboard, WCAG 2.2 AA and ≤500 KiB compressed initial shell | No browser implementation or measurement | Not implemented | Repo inventory | Implement and measure |
| Access / RESIDENT | Public signup, own cases, recovery, expiry/delegation per rollout request | Staff-only private paths and no resident client | Not implemented | Auth and runbook | Design optional verified resident identity |
| Delivery / EMULATOR | One-command local test/demo seeded with no live credentials | Demo, seed, independent receiver and replay commands provided | Fully implemented and verified | Local demo and replay | Close Linux CI gap |
| Delivery / CONTRACT | Fastify versioned schemas, DTOs, generated OpenAPI, documented CLI/package boundaries | Versioned REST, consolidated paths, generated contract, separated code | Modified from the original PRD | OpenAPI valid, crosswalk below | Align client to actual contract and version future changes |
| Delivery / CI | Reproducible lint/build, rules, integration, E2E and proof on clean checkout | Workflow exists; current hosted E2E fails and later checks skip | Broken or non-functional on hosted CI | GitHub run 48455660455 | Fix and verify clean pipeline |
| Delivery / PERF | Warm p95 ≤2s across main calls and quota/load envelope | Local assigned-read p95 133ms/18; full workload and cold run unavailable | Partially implemented | T21 | Hosted workload and OCR concurrency stress |
| Delivery / AI-FALLBACK | Always available deterministic bounded planner and no provider authority | Typed plans plus strict optional fixture suggestion and timeout | Fully implemented and verified | T20, B09 | Safeguard broader inputs |
| Delivery / GEMINI | Opt-in pinned free-tier Gemini on synthetic fixtures only | Guarded HTTP adapter and mocked/negative tests, no live call | Implemented but not tested live or independently | Worker and unit/API | Verify selected model and free-tier terms |
| Delivery / LAB-CPU | Exact independent synthetic solver with 4–12 options and reference equivalence | CPU, estimator and Aer comparisons isolated from API | Fully implemented and verified | B14, four unit tests | Keep research reproducible |
| Delivery / LAB-CLOUD | Optional QpiAI alias and IBM Open Plan with explicitly checked quota and metering | Opt-in adapters, fail-closed and typed skips; no live verification | Implemented but not tested live or independently | Providers and lab tests | Verify entitlements, costs and result audit |
| Discovery / ALL-INDIA | Official connections and public discovery for every State/UT | Static 36-entry directory with approved-scope indication | Newly added beyond the original PRD | API and directory test | Add LGD locality and current official links |
| Discovery / SOUTH-LAW | Current exact and comprehensive official law and record scope, 2020–26 | Dated six-jurisdiction plus central legal references and partial public source retrieval | Partially implemented | 156 tuned retrieval tests, 34 URL catalog | Review completeness/currentness and held-out accuracy |
| Discovery / TRAIN-RECORDS | Train with comprehensive real government parcel data | No collection or training on real parcel-level data | Not implemented | Synthetic fixtures and official text corpus | Define scope and lawful approved data first |
| Discovery / LYZR | Optional credit-funded Agent Studio inference and potential hosting | Synthetic HTTP inference adapter only, mocked transport | Newly added beyond the original PRD | Day 2/API | Validate real workspace if approved |
| Discovery / CASE-STUDIES | Research analogous organizations, implement lessons and one-page note | Source notes, PDF and documented record/release/replay changes | Newly added beyond the original PRD | Case-study notes and Day 3 verification | Measure outcomes after field release |
| Pilot / DISCOVERY | Observe 20–30 eligible cases and approved provider/route interviews | No authorized field evidence | Not implemented | Whole project §7 | Field consent and baseline |
| Pilot / P1 | One approved taluk, inheritance first, separate authorization for others | Three synthetic paths, no approved deployment or partner | Not implemented | Runbook | Pilot gate with named site |
| Pilot / P2 | Second approved site, safe funded repeatability, named integrations | Public directory and extension shapes only | Not implemented | Runbook | Secure separate scope and repeat study |
| Pilot / IMPACT | Three-arm comparison, 30-day returns, time and travel, 20% lower staff time and 15-point improvement hypotheses | No outcomes observed | Not implemented | Whole project §7 | Pre-register and measure |
| Pilot / TEACHBACK | 90% overall and 85% in specified access groups, independent safe route and usability | Automated content only | Not implemented | T13 and whole project §7 | Field study with subgroup denominators |
| Pilot / ECONOMICS | 90-day institutional contract, receipts, unit economics and two paid renewals | PRD examples only: ₹299/101.6% retained break-even; ₹5,700 vs ₹4,500 local cost model | Not implemented | Whole project §7 | Verify actual volumes, full cost, payments and renewal |
| Pilot / OWNERS | Product/backend/client/language/procedure/safety/finance ownership | Repository identifies role boundaries, operational assignments and sign-offs unverified | Partially implemented | Whole project §8 and runbook | Confirm named responsible parties |

### Acceptance tests T01–T23

Test/report identifiers cite the retained verification record and the fresh runs distinguished in section K. Full field acceptance can remain partial after an automated pass. [Acceptance evidence](docs/test-report.md#acceptance-ids)

| ID | Original acceptance | Observed evidence | Status | Remaining work |
| --- | --- | --- | --- | --- |
| T01 | Three journeys, advisory outputs and CLI end-to-end | Local E2E demo and scenario | Fully implemented and verified | Close hosted E2E |
| T02 | Mixed unit and survey suffix conflict with original strings | Unit and Locate benchmark | Fully implemented and verified | Broader source forms |
| T03 | Malformed, blurred or oversized document and manual fallback | Local Poppler/Tesseract and API/E2E | Fully implemented and verified | Real assisted forms and safe workstation |
| T04 | Critical source pointer and reviewer | Unit/API, integration and benchmark | Fully implemented and verified | Evidence viewer |
| T05 | Expired pack or stale source produces safe questions | Unit and benchmark | Fully implemented and verified | Verified current live alternatives |
| T06 | Concurrent mutations sharing ETag conflict | Integration | Fully implemented and verified | Hosted contention test |
| T07 | Independent scoped approval, digest, expiry and actor validity | Integration and Record | Fully implemented and verified | Real operating roles |
| T08 | Reconcile committed effect after response loss and restart | Local E2E and Alert | Implemented using mock or simulated data | Rehearse approved production provider only if adopted |
| T09 | Minimized receiver projection and single acknowledgement | Integration and Alert | Implemented using mock or simulated data | Mock access remains isolated |
| T10 | Tenant, role, Firebase audience and assignment scoping | Rules and integration | Fully implemented and verified | Real IAM review |
| T11 | Public route invariance before/after independent help visit | Automated response invariance | Partially implemented | Independent physical study |
| T12 | Physical confidentiality and safe accessible alternatives | Structured assistance and CLI | Partially implemented | Venue, queue, shared device and printer tests |
| T13 | Kannada native teach-back and no-phone routes | String/font, language parity tests and readback | Partially implemented | Native and access-group comprehension |
| T14 | No-model/offline, quota and actual hosting fallbacks | Injected authority/quota failures and static offline CLI | Partially implemented | Hosted outages and quotas |
| T15 | V01 exact range, V02 thin, V03 conflict, V04 invalid or dispersed | Four golden outcomes, no abstention bounds | Implemented using mock or simulated data | Held-out external validation |
| T16 | Authorized notice date checked time and timezone retained | Integration and Alert | Implemented using mock or simulated data | Actual official-source workflow |
| T17 | Separate receipt, official status, scheduled reminder and packet types | Timeline/durable replay checks | Fully implemented and verified | Client presentation |
| T18 | Sensitive lifecycle, purging, hold, backup and restore | Emulator metadata capsule and denied restore | Partially implemented | Independent full recovery rehearsal |
| T19 | Usable locally rendered Kannada A4 | Tagged PDF, font, grayscale and visual review | Partially implemented | Physical print and assistive technology |
| T20 | Malformed, limited, timeout and no-model fallback | Unit/API and adapter tests | Fully implemented and verified | Live fixture path only if authorized |
| T21 | Accessible and performant constrained client/API | Signed cursors and warm local measurement | Partially implemented | Browser and hosted load |
| T22 | No critical confidentiality issue in real pilot | Auth/custody feature checks | Partially implemented | Independent pilot privacy evidence and OS controls |
| T23 | Held-out authorized comparable/valuation coverage and error | Synthetic vectors and live numeric block | Not implemented | Approved data and external appraisal review |

### Official document collection evidence

The collector downloads an explicit catalog of HTTPS government and NIC sources, checks robots policy, disables redirects, limits document bytes to 32 MiB and uses bounded PDF text extraction with optional OCR. The existing manifest reports 34 sources. Status counts are 3 AVAILABLE, 8 HTML_SERVICE_PAGE, 2 OCR_NEEDS_REVIEW, 16 ROBOTS_UNREACHABLE, 2 ROBOTS_HTTP_302, 1 ROBOTS_HTTP_403, 1 CRAWL_DISALLOWED and 1 HTTP_302. A source can carry indexed segments and an OCR-review flag. New fetches can change coverage. Index file names contain the source ID and content digest from the manifest. Runtime returns up to ten citations and index status, including UNCOLLECTED and INDEX_MISSING. The API performs no live lookup. [Collector](scripts/collect-south-india.py) · [Catalog](packs/south-india-sources.json) · [Runtime search](packs/south-india-corpus.ts)

### REST, persistence and delivery variances

| Planned item | Actual behavior and source |
| --- | --- |
| Backend PRD §7.1 route family | All named core families are present in section E. Current implementation adds `/sources` inventory, `/proposals/{id}` inspection, `/records` history, `/packets/{packetId}/peek` alias, individual staged pack GET, separate audit retention and hold/backup/restore, and three India discovery/reference families. [HTTP registry](apps/api/app.ts) |
| Front-end audio/static locale assets | Existing text and font are local code/assets. No sanctioned audio resource or voice endpoint. |
| Draft versus consequential result | Ordinary HTTP writes use mutation receipts. Long-running intake and agent work are polled, and sandbox enqueue returns 202. Decisions, enqueue, packet issuance and ack use immutable scope checks and replay key rather than an arbitrary new ETag. |
| Backend PRD §6 stored schema version on all docs and server-native timestamp | The checked-in model uses application UTC ISO strings and does not attach a schema version to every row. Pack, packet, case revision and valuation have their own version concepts. [Core](apps/api/core.ts) · [Model](packages/contracts/model.ts) |
| Durable job leasing/retry and retention | Job expires into reacquisition after transient data loss, with one attempt and no durable raw payload. Idempotency is a stable receipt record with creation time and scoped retention, without standalone per-entry expiry. [Workers](apps/api/workers.ts) · [Retention](apps/api/ops.ts) |
| Draft checks and output persistence | Current snapshot embeds material, audit and immutable side rows retain history, and the app caps material to 180,000 serialized bytes. The PRD's preferred ~32 KiB document envelope is not a hard application bound. PDF bytes are rendered on demand. |
| Authorized office and connector health | Readiness probes store availability. It does not independently run OCR, Chromium or all optional model/providers or assert physical contact availability. |
| Build order and handoff | Backend, CLI, report, sandbox and reproducible local evidence exist. Asset/frontend authoring, approved named location, deployment and field sign-off remain as matrix rows. |

## N. Development history

| Stage | Reconstructable change and effect |
| --- | --- |
| Design baseline | Chose backend-first delivery, one fictional Karnataka pack, local source custody, independent action approval and traceable advisory rather than a title decision. Product PRD preserved future browser, voice and approved pilot acceptance. |
| Day 1 Locate | Local PDF and OCR variants, human pointers, exact parcel/unit comparison, official-source snapshot and directory. OCR mode recovered Kannada suffix on the fixture. Phrase/acronym ranking removed false hits and recovered missed references. |
| Day 2 Inform | Three bilingual readiness paths, source-linked question, staged lender/valuation paths and deterministic fallback. 100 fixed scenario benchmark drove abbreviation, separator, units and unresolved-area routing fixes. Lyzr rehearsal used mock transport. |
| Case studies | External analogues informed paginated records, audience release scope, stale valuation withholding and acknowledgement separation. A source note and a PDF brief exist in the repository. [Case studies](docs/case-studies.md) · [One-page brief](output/pdf/lira-case-study-brief.pdf) |
| Day 3 Record | Durable decision history and authorized snapshots, print layouts and exact hash/receipt handling at read/render time. Benchmark exercises injected storage faults and render races. |
| Day 4 Alert | Separate internal dates, verified source updates and sandbox receipts; summary independent of page size. Tightened stale action lookup and receipt binding after 26/30 baseline. |
| GitHub publication | Current visible history contains one consolidated source commit. Remote main matches it. Hosted verification failed in E2E. Before/after restoration of untracked intermediate implementations is unsupported. |

## O. Remaining work and technical debt

| Priority | Finding | Completion evidence |
| --- | --- | --- |
| Critical | Real-data launch authorization and privacy framework. | Approved accountable operator, data/role scope, approved pack and independent field confidentiality, legal assessment and incident/custody workflow. Until then release only named fiction. |
| Critical | Real numeric valuation release is blocked. | Independent legal and valuation sign-off, permitted sources and held-out local coverage/error by cohort, published abstention criteria. Keep the live gate until accepted. |
| High | Hosted E2E failure. | Retrieve the failed Linux assertion, reproduce with CI binaries, fix implementation or deterministic harness as appropriate and obtain a green clean workflow. Current audit leaves code untouched. |
| High | Public abuse and infrastructure controls. | HTTPS ingress, isolated fixture project, backend IAM, small public budgets, monitoring/alerts, secret rotation, backup/restore drill and deployment automation. |
| High | Government corpus and national rollout coverage. | One signed-off locality per authorized rollout, versioned provenance/currentness, tested inaccessible-source fallback, verified fee/lender terms, machine-readable gaps and an independent benchmark. No implied national geocoding or universal legal support. |
| High | Accessible client and resident identity. | Case-scoped sign-up/recovery/delegation, vendor/phone privacy, Kannada human-review and teach-back, safe on-device offline UX, budget Android, keyboard/screen reader and real printer tests. |
| High | Scope of operational recovery. | Durable uploads or explicit reacquisition behavior, strict work closure, protect audit retention and minimize restore dependencies, test recovery on separate host/data backups. |
| Medium | Fixture/hardcode inventory. | Keep fictional roster, lender, contacts, sources, dates, local project ID, scenario corpus, deadlines and output ranges conspicuously labeled. Parameterize only after approved pack. Preserve pinned examples for tests. |
| Medium | Provider caps and availability. | Verify workspace cost and behavior within a fixed policy. Optional provider live tests for selected route only; global caps and provider quotas under concurrent/restart stress. |
| Medium | Runtime packaging and supply-chain hygiene. | Separate and patch development/emulator tooling, lock OCR/browser versions on Linux, capture benchmark artifacts, execute current dependency scans. |
| Medium | Legal search and language accuracy. | Add held-out diversified retrieval set, measured currentness and source parser drift checks, document gaps for scan-only sources and high-stakes reference review. |
| Low | Quantum research adapters. | Elect to test provider access on synthetic workloads, record cost/skip metrics and retain isolation from case logic. |
| Low | Commercial and impact results. | Pre-register evaluation and renewal criteria. No purchase or impact claim without receipts and field data. |

## P. Project completion report

**55 scored requirements** plus **3 additions** and **23 separately reported acceptance tests**. Overall implementation completion is **34.5/55 (62.7%)** by the rubric below. Completion points describe software coverage at the target scope written in section M.

| Classification | Count | Points per requirement |
| --- | ---: | ---: |
| Fully implemented and verified | 15 | 1 |
| Partially implemented | 18 | 0.5 |
| Not implemented | 11 | 0 |
| Implemented but not tested live or independently | 3 | 1 |
| Implemented using mock or simulated data | 6 | 1 |
| Modified from the original PRD | 1 | 1 |
| Newly added beyond the original PRD | 3 | excluded |
| Broken or non-functional on hosted CI | 1 | 0.5 |

Strictly fully implemented and verified **15**. Full implementation points including fixture-target, modified and independently untested implementations **25**. Partial or known broken verification paths **19**, of which **1** is a hosted failure. Missing **11**. Full target with direct automated verification **22** using F, S and M, with simulation counted only for the fiction target and partial field checks omitted. Individual test case counts in section K do not enter these totals.

Each matrix row has equal weight. Score 1 for a complete row at its expressly stated target (including required simulation, supported contract modification and untested code), 0.5 for limited implementation or a failing required release path with a working local subset, and 0 for an absent feature. The matrix treats planned real integration and test double as separate when the requirements differ. Addition rows receive no denominator or credit. The 23 acceptance IDs, design illustrations, empirical target numbers and individual test cases are coverage cross-references with no additional weighting. Percentages are rounded to one decimal.

| Module | Points | Requirements | Completion |
| --- | ---: | ---: | ---: |
| Locate | 7 | 7 | 100.0% |
| Inform | 3.5 | 4 | 87.5% |
| Record | 5.5 | 7 | 78.6% |
| Alert | 2.5 | 3 | 83.3% |
| Governance | 6.5 | 12 | 54.2% |
| Access | 1.5 | 5 | 30.0% |
| Delivery | 7 | 8 | 87.5% |
| Discovery | 0.5 | 2 | 25.0% |
| Pilot | 0.5 | 7 | 7.1% |

The local fictional demo runs through all three core journeys. The hosted workflow has an unresolved E2E failure. Real public release remains blocked. Major gates are reliable deployment, named approved authorities and source/pack rights, resident access and accessibility, physical and digital privacy assurance, independently validated valuation, and service operations.

## Q. Future development roadmap

1. **Stabilize the fictional release.** Reproduce and close Linux E2E failure. Run lint, type checks, Rules, integration, E2E, contract drift validation and four simulation suites from one SHA. Publish rerun logs and a reproducible offline demo/replay bundle with clear fiction labeling.
2. **Validate one reviewed location before widening.** Confirm owner, source scope, grievance/retention, official routes, fees, date policy and procedures for unusual tenure and disputed evidence. Audit the protected independent route and alternate. Refresh corpus source statuses, mark dates and exercise questions-only fallback. Gate nationwide directory from case workflow availability.
3. **Build the actual client on the stable REST contract.** Provide language and region check, staff workflows, source pointer inspection, read-aloud and teach-back, safe access with no phone, A4 pickup, timeline and role-limited accounts. Add separate resident signup, recovery, own-case grants, sharing expiry and low-bandwidth cache once approved. Measure mobile size, WCAG 2.2 AA and population comprehension as defined in the PRD.
4. **Prove operational controls.** Harden named hosted fixture ingress, trust boundaries and secrets, run physical confidentiality, outage and recovery drills, document custody, use independent reviewed penetration and deletion exercises. Establish RTO/RPO and monitor errors, quotas and costs before any real intake.
5. **Pilot inheritance under authorization.** Observe 20–30 eligible starts, compare usual practice versus reviewed checklist versus LiRA, track 30-day returns and total work. Preserve neutral alternatives, explicit unknowns and independently assessed harm. Advance sale and borrow only after separate scope and partner approvals.
6. **Validate valuation and integrations separately.** Collect permitted closed sales, document excluded data, qualify local methods with independent held-out evaluation and publish range coverage and abstention results. Validate exact partner payload, recipient, expiry, consent, retries and reconciliation before enabling any lender/authority/notification capability. Preserve current fixture scope and native human approvals.
7. **Earn repeatability and commercial evidence.** Verify second site and pack, language review, costs, renewals and sustained workload. Optional providers and quantum studies remain separate experiments with clear cost caps and no effect on case decisions.
