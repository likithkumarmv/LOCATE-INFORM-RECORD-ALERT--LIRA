# What I Have Built So Far: LiRA (Locate, Inform, Record, Alert)

A plain-language summary of everything in this project as of **11 December 2026**.
For full technical detail, see [COMPLETE_AS_BUILT_PRD.md](COMPLETE_AS_BUILT_PRD.md).

GitHub: https://github.com/likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA

---

## 1. What LiRA is

LiRA helps a farming household in Karnataka prepare for one of three land tasks:

- **Inherit**: transfer land after a family member dies
- **Sell**: check the records before selling
- **Borrow**: use land as loan collateral

Land records in India are often split across papers and portals that disagree. LiRA collects the
documents, reads them, shows where they disagree, and tells the family **which office to visit and
what to ask**, in **Kannada or English**.

**What LiRA does not do:** it never decides who owns land, never decides a loan, and never files
anything with the government. Offices, courts and lenders make those decisions. LiRA only prepares
the family and keeps a careful record.

**Who uses it:**

| Person | What they do |
| --- | --- |
| Desk operator | Helps a resident (even one with no phone), uploads documents, prepares the case |
| Reviewer | Checks the extracted facts and approves anything that goes out |
| Administrator | Manages staff seats and data retention |
| Policy publisher / policy reviewer | Write and approve the local rules ("packs") |
| Mock office | A pretend government office that receives questions (for testing) |
| Anyone (public) | Can get generic help and directions without an account |

**Current state:** a working **backend + command-line demo** using **fictional data**. There is no
website or mobile app yet, and it is not deployed for real users.

---

## 2. The four parts of the name

| Part | What it does |
| --- | --- |
| **Locate** | Takes in documents (PDF or photo), reads them with OCR, finds the survey number and land size, and compares them exactly (for example, it spots that `42/2` and `42/2A` are different parcels) |
| **Inform** | Builds a bilingual checklist: what is wrong, which document says so, and the one next question to ask at which office |
| **Record** | Keeps every change as a permanent version, gets a reviewer's approval, and prints a proper A4 PDF packet in Kannada |
| **Alert** | Tracks reminders, official notices and status updates, and the replies from the (mock) office |

---

## 3. Every feature

1. **Case intake**: choose goal (inherit/sell/borrow), language, locality, purpose and consent version. If the local rules are missing or out of date, it only gives safe questions instead of advice.
2. **Case lifecycle**: create, edit, assign to staff, close, withdraw. Every change is versioned and audited.
3. **Document upload**: PDF or image, up to 10 MB, 15 pages, about 20 megapixels. Files are checked for type and safety (no encrypted PDFs, no PDFs with JavaScript or attachments). Manual entry and built-in test documents are also supported.
4. **Offline OCR**: reads Kannada and English with Tesseract and Poppler on the local machine. No paid cloud OCR. Uploaded files are deleted after processing.
5. **Source pointers**: every extracted value remembers its document, page and exact original text.
6. **Human review**: a reviewer marks each value as confirmed, rejected, declared or unresolved.
7. **Exact comparison**: land areas use exact fractions (no rounding errors), Kannada digits are understood, and survey suffixes like `2A` are kept. Disagreements are shown, never hidden.
8. **Inheritance path**: keeps "recorded owner" separate from "claimed relative", finds missing documents, and points to the revenue office.
9. **Sale path**: compares parcel, size, deed, encumbrance and survey sketch, and points to the survey office.
10. **Borrow path**: uses lender details only if the local rules include them; otherwise gives a generic lender enquiry.
11. **Valuation (land price range)**: uses 5–9 comparable sales (min–max) or 10 or more (10th–90th percentile), with exact rupee amounts and a confidence level. It **refuses to give a number** when data is thin, conflicting or too spread out. Example: ₹14.7–16.8 lakh, LOW confidence. Real-world numbers are switched off by design.
12. **Bilingual guidance**: Kannada/English checklist with reason, source, uncertainty and next step; repeat, pause and no-phone options.
13. **Public help**: anonymous, identical help for every visitor, with no tracking.
14. **All-India directory**: official land-record sources for all 28 states and 8 union territories (read-only).
15. **Legal reference lookup**: law references for India, Andhra Pradesh, Karnataka, Kerala, Tamil Nadu, Telangana and Puducherry.
16. **South India law search**: searches locally collected official government texts (34 sources catalogued, 13 indexed) and returns citations.
17. **Policy packs**: local rules with dates, office routes, fees and lender info. One person stages a pack and a different person publishes it.
18. **Agent planner**: a deterministic step-by-step plan (read goal → check documents → check pack → plan question → replan once). Optional AI (Gemini or Lyzr) can only *suggest*, on fake data only, and is off by default.
19. **Proposal and approval**: the operator proposes an action; a **different** reviewer approves or declines it. Approvals expire and are rechecked at use.
20. **A4 PDF packet**: printed locally with Chromium and a bundled Noto Sans Kannada font. Tagged, accessible PDF with no internet access while rendering. Different versions for the applicant and for staff.
21. **Sandbox office handoff**: an approved question becomes exactly one task. The mock office pulls it and acknowledges once. If a response is lost or the server restarts, retrying is safe and never creates duplicates.
22. **Alerts and timeline**: reminders, verified official notices (original date text kept) and office replies, all on one timeline.
23. **Retention**: legal hold, dry-run before deletion, resumable purge, minimal "tombstone" record, encrypted (AES-GCM) backup and narrow restore.
24. **Quantum scheduling lab** (separate experiment): a Python lab that solves small synthetic queue problems exactly and compares with quantum simulators. It never affects real cases.

---

## 4. Technology used

| Area | Tools |
| --- | --- |
| Language/runtime | TypeScript (strict), Node 24.19.0, npm 11.17.0 |
| API server | Fastify 5 with TypeBox schemas and OpenAPI 3.1 |
| Login and database | Firebase Auth + Firestore (local emulators for the demo, project `demo-lira`) |
| Document reading | Poppler (PDF tools), Tesseract 5 (Kannada + English models bundled), Sharp (images) |
| PDF printing | Playwright Core + Chromium/Edge, Noto Sans Kannada font |
| Optional AI | Gemini and Lyzr adapters (fake data only, off by default) |
| Tests | Node's built-in test runner, ESLint |
| Lab | Python, optional Qiskit/Aer; QpiAI/IBM adapters gated off |
| CI | GitHub Actions (Ubuntu) |

**Design choices:** one server (simple and safe), pure functions for all rules (results are repeatable),
documents processed only locally, and every risky action needs two different people.

---

## 5. Project folders

| Folder | What is inside |
| --- | --- |
| `apps/api/` | The REST server: `app.ts` (routes), `core.ts` (permissions, versions, safe retries), `cases.ts`, `effects.ts` (approvals, packets, sandbox), `ops.ts` (staff, packs, retention), `workers.ts` (OCR jobs, planner), `config.ts`, `lyzr.ts`, `main.ts` |
| `apps/desk-cli/` | Command-line desk app and the full demo story |
| `apps/mock-office/` | The pretend government office that receives and acknowledges questions |
| `packages/contracts/` | Shared data types, schemas, error codes, `openapi.json` |
| `packages/domain/` | Pure rules: exact maths, parcel comparison, policy, guidance, explanations, valuation |
| `packages/evidence/` | Document safety checks, OCR/PDF reading, child-process worker, Tesseract models |
| `packages/firebase/` | Firestore adapter (plus an in-memory version for tests) |
| `packages/reporting/` | A4 PDF printer and the Kannada font |
| `packs/` | Karnataka fictional pack, India directory, legal references, South India corpus search |
| `fixtures/` | 30 fictional cases, seed data and a sample Kannada scan |
| `scripts/` | Emulator runner, demo scenarios, benchmarks, official-source collector |
| `tests/` | Unit, rules, integration and end-to-end tests |
| `experiments/quantum/` | The quantum scheduling lab |
| `docs/` | Runbook, test report, case studies |
| `output/pdf/` | One-page case-study brief |
| `.github/workflows/` | CI pipeline |

---

## 6. The API (61 operations)

All private routes need a Firebase login token and the right staff role. Write requests need an
`Idempotency-Key` (safe retries) and often an `If-Match` version (stops two people overwriting each other).

| Group | Endpoints |
| --- | --- |
| Health | `GET /v1/health/live`, `GET /v1/health/ready` |
| Public (no login) | help, guidance, land-law lookup, list of jurisdictions, one jurisdiction |
| Me | `GET /orgs/{org}/me` |
| Cases | list, create, read, edit, close, withdraw, assign |
| Sources | add fixture, add manual, import file, list, read one |
| Review and results | review fact, findings, checklist, explanation, recompute |
| Valuation | add comparable, review comparable, evaluate, read valuation |
| Agent | start plan run, read run |
| Records and approvals | history, create proposal, read proposal, decide (approve/decline) |
| Sandbox | enqueue approved action, read action, office inbox, office acknowledge |
| Packets | issue packet, read, peek, download PDF |
| Alerts | add official event, verify event, add reminder, timeline, alerts |
| Jobs | read OCR job |
| Packs | list, stage, read version, publish |
| Staff | change member role |
| Audit and retention | audit log, legal hold, retention run, audit retention, backup, restore |

The full contract is in [`packages/contracts/openapi.json`](packages/contracts/openapi.json).

---

## 7. Data stored (Firestore)

Organisations hold **members**, **cases**, **jobs**, **agent runs**, **sandbox inbox and receipts**,
**policy packs**, **public help**, **audit log**, **idempotency records**, **retention runs**,
**tombstones** and **backup exports**.
Each case holds **revisions** (permanent snapshots), **sources**, **facts**, **findings**,
**comparables**, **valuations**, **proposals**, **approvals**, **packets**, **events** and **AI budgets**.
Browser access to the database is completely blocked; only the server can read and write.

---

## 8. Security and privacy

- Firebase token checked, including revocation, verified email and correct project
- Every request checks the staff role **and** whether that case is assigned to them
- Operator and reviewer must be different people; the same applies to pack publisher and pack reviewer
- Signed page cursors (expire in 15 minutes), content hashes, receipt checks
- Uploaded files are checked, processed locally and deleted
- Logs hide raw data and login headers
- Encrypted backups (AES-GCM)
- Rate limits: 240 requests per minute per staff member, 960 per client
- Real connectors and paid integrations **cause startup to fail** if switched on

---

## 9. Testing and results

| Suite | Result |
| --- | --- |
| Lint and typecheck | Clean |
| Unit/API tests | 18/18 pass |
| Firestore rules tests | 1/1 pass |
| Integration tests | 9 pass |
| End-to-end tests | 4/4 pass (local Windows and Linux) |
| Lab tests | 4/4 pass |
| Official-source search benchmark | 156/156 |
| Locate/Inform benchmark | 100/100 |
| Record benchmark | 28/28 |
| Alert benchmark | 30/30 |
| Speed | Warm p95 of about 28–133 ms for 18 reads (target under 2 s) |

These benchmarks use fixed fictional scenarios, so they show the code works as designed, not real-world accuracy.

### CI fix done today (11 December 2026)

GitHub CI was failing at the end-to-end step on the Ubuntu 26.04 runner. Two causes were found and fixed:

1. **OCR misread `42/2A` as `42/2`** on Linux Tesseract 5.5. Small image scans are now upscaled to 2600 px before OCR, the same as PDF pages (`packages/evidence/importer.ts`).
2. **PDF printing failed** because the code picked the runner's system Google Chrome. It now prefers Playwright's own Chromium, and real print errors are now logged (`packages/reporting/print.ts`).

Pushed on branch `fix/ci-e2e-linux` (commit `3059e61`). Final green CI is pending confirmation.

---

## 10. How to run it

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
```

You need Node 24.19.0, Java (for the Firebase emulators), Poppler, Tesseract 5 and Chromium or Edge.
`npm run demo:all` runs the whole fictional story with the mock office and needs no passwords.

**Run modes:** `EMULATOR` (works locally), `HOSTED_FIXTURE` (code ready, not deployed),
`AUTHORIZED_DESK` (code ready, needs real approval), `LAB` (quantum experiment).

---

## 11. Progress against the original plan

**Overall: 34.5 of 55 requirements, about 63% complete.**

| Module | Completion |
| --- | ---: |
| Locate | 100% |
| Inform | 87.5% |
| Delivery | 87.5% |
| Alert | 83.3% |
| Record | 78.6% |
| Governance | 54.2% |
| Access | 30% |
| Discovery | 25% |
| Pilot | 7.1% |

**Added beyond the original plan:** All-India directory, Lyzr adapter, case-study research.

---

## 12. Not built yet

- A website or mobile app for staff and residents (including accessibility and audio)
- Resident sign-up and accounts
- A real deployment (hosting, domain, HTTPS, monitoring)
- Real government or lender connections (the interfaces exist but are switched off)
- Real land price numbers (blocked until independently validated)
- Maps or GPS view
- Approved real local rules for any taluk
- A field pilot with real families
- Legal/privacy (DPDP) review and a security audit

## 13. Next steps

1. Confirm CI is green and merge the fix
2. Validate one real location with approved rules
3. Build the staff/resident client on the existing API
4. Prove hosting, security and recovery
5. Pilot the inheritance journey with authorization
6. Validate valuation and real integrations separately
7. Show repeatability and commercial results
