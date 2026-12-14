# LiRA: Locate · Inform · Record · Alert — complete project details

**Every heir heard. Every record honest.**
State as of 12 December 2026, commit `f62e8f7`.

## Status key

| Mark | Meaning |
|---|---|
| ✅ WORKS | Built; covered by automated tests and/or seen on screen, in practice mode |
| 🟡 UNPROVEN | Built, but never tried against the real outside service or a real user |
| 🟠 PARTIAL | Works only in part; the gap is stated |
| 🔵 SERVER ONLY | Exists in the server; no screen uses it |
| 🧪 SIMULATED | Pretends; nothing real happens |
| ❌ NOT BUILT | Does not exist |

---

## 1. The problem

Hackathon problem statement 1.2 (category: Agentic AI): *"Land records are too unclear to sell, inherit or borrow against."*

When a landholder dies, the record often stays in their name. One person does the paperwork; daughters, married sisters and relatives who live elsewhere may never be told. Rural land rarely has a credible valuation, so lenders stay away.

## 2. What LiRA is and is not

**Is:** a staffed desk tool that finds everyone who may be an heir, tells them, records what they say, shows honestly who was not reached, gets the file ready for the offices and a bank's advocate, and points out defects.

**Is not:** a title certificate, legal notice, legal advice, land appraisal, loan decision or consent to give up land. Nothing here decides ownership.

| Word | Meaning |
|---|---|
| Locate | Record the family and the parcel; rules say who must be contacted |
| Inform | SMS, call, letter or visit, privately |
| Record | Answers kept as versions, never edited |
| Alert | Everyone told at the same moment of submission and official outcomes |

## 3. Users and roles

| Role | Does | Screens |
|---|---|---|
| Operator | Creates cases, family, numbers, outreach, records, proposals | Cases, Grievances |
| Reviewer | Second person: confirms submission and visits, official dates and outcomes | Review queue, Cases, Call scripts |
| Central reviewer | Sensitive second approvals, spoken answers, ends objections, releases holds, audits pay | Review queue, Cases, Data requests, Grievances, Report, Scripts |
| Safety lead | Protected heirs, duress alerts, freeze, releases holds, neutral-fund override | Cases, Data requests, Grievances, Report |
| DLSA partner | Legal aid; freeze a file | Freeze screen |
| Admin | Add and block staff, assign cases, activity log, sign the log | Admin, Report |
| Family member (no account) | Own file by phone code | "My family's land" |
| Public (no account) | Help, watchlist, seal check, case index, law references | Public pages |

Non-central staff see only cases assigned to them.

---

## 4. Journey of one case

1. ✅ Open a case: goal (inherit, sell, borrow), language, pilot area and survey details (district, taluk, hobli, village, survey number, hissa).
2. ✅ Record the family as H1, H2… (no names).
3. ✅ Answer the succession questions.
4. ✅ Work out who must be contacted.
5. ✅ Add phone numbers with their source.
6. ✅ Start outreach. 🧪 "Call heirs now" in practice mode. 🟡 Real calls.
7. ✅ Answers update each heir's status.
8. ✅ Fill the Land & price (including filing), Scan records and Fees tabs.
9. ✅ Readiness shows COMPLETE or INCOMPLETE with reasons.
10. ✅ Operator proposes submission; a different person confirms.
11. 🧪 Every heir is told (SMS is recorded, not sent).
12. ✅ Watch for official dates and outcomes; compare the official owner list.
13. ✅ Print sealed packs.

---

## 5. Features by area

### 5.1 Cases
| Feature | Status |
|---|---|
| Create case; one open case per goal per parcel | ✅ |
| Parcel required outside practice mode | ✅ |
| Differences in spaces, case and punctuation ignored for parcels | ✅ |
| Different spellings of a village name treated as different land | 🟠 known gap |
| Case with an objection cannot be closed, withdrawn or replaced | ✅ |
| Close / withdraw a case | 🔵 |
| Card and pipeline views, search, filters, 3D land of cases, Ctrl+K search | ✅ |
| Admin assigns staff to a case | ✅ |
| Legal hold, retention runs, encrypted backup and restore | 🔵 |
| Two people editing at once: second save refused; repeat clicks act once | ✅ |

### 5.2 Family and succession
| Feature | Status |
|---|---|
| Family entry: relation, sex, alive state, minor, guardian, language, own phone, elderly | ✅ |
| Add a person left out later (contact list must be redone) | ✅ |
| Rules for who must be contacted (includes rather than excludes) | ✅ |
| Open questions: religion, acquisition, partition, will, death date, remarriage, daughters | ✅ |
| Family tree diagram and 3D family view | ✅ |
| Unprimed sibling list from a heir | ✅ |
| Death claim: flagged, heir not removed | ✅ |
| Warning flags, closed by two people | ✅ |
| Same-day confirmations by several women raise a flag | ✅ |
| Legal cautions: daughters are coparceners; oral partition invalid; Muslim farm land needs an advocate; will over one third; Christian probate; minor needs court permission; notarised give-up affidavit has no effect | ✅ |
| Mediation blocked for minor, forgery, unreached or protected heir | ✅ |
| Heir identity tier, proposed and confirmed | 🔵 |

### 5.3 Phone numbers
| Rule | Status |
|---|---|
| Stored encrypted; staff see last 2 digits | ✅ |
| Counts if from the heir or their document, or two non-applicant heirs | ✅ |
| Applicant's, operator's or centre's number blocked as another heir's | ✅ |
| Number reused across cases needs central review | ✅ |
| Proof that a number really belongs to the heir | ❌ a friend's number can be entered as the heir's |

### 5.4 Outreach
| Feature | Status |
|---|---|
| Ladder: SMS and call day 0, second call, ask for another number (day 2), letter (day 3), visit (day 5) | ✅ scheduling |
| At most 1 SMS and 2 calls before consent; calls 10:00–19:00 IST; spending cap hands to neutral fund | ✅ |
| Scheduled steps saved in the database (survive restart) | ✅ |
| Steps run by themselves | 🟠 need a running server and an outside cron (`/v1/internal/cron/tick`); not set up |
| Real voice calls via Twilio (keypad) or Bolna | 🟡 a test call rang once; a full LiRA call has not been completed |
| Real SMS | ❌ 🧪 recorded only |
| Letters and visits | ✅ recorded as tasks; people do them |
| No phone provider online: nothing is "called", button greyed | ✅ |
| Mark an heir "not reached": operator proposes, central confirms | ✅ |
| Opt-out: number deleted and blocked 90 days across cases | ✅ |
| Protected mode (no calls or SMS; met in person) | 🟠 set by the silent distress key; no screen button for the manual route |
| Missed-call callback | 🟡 webhook built; no live number |
| Heir reads back own statement by receipt code or callback | 🟡 |

### 5.5 What the call says (Kannada, English, Tamil, Telugu, Marathi)
1. Notice first: information only, not legal notice; keys saved; never asks money, OTP or Aadhaar. **1** consent and safe, **9** later, **0** a person, **8** refuse and block, **\*** someone is pressing me.
2. Anyone missing? **1** no, **2** yes, **3** dispute.
3. Anything wrong? **1** no, **2** yes, **3** dispute.
4. Read-back. **1** correct, **2** again. "Heard" only after this.
5. Keep answer and tell of changes? **1** yes, **2** no.
6. Closing: free legal aid; your answer gives up no right, only a registered deed can; daughters too may have a right.

| Feature | Status |
|---|---|
| Keypad flow and statuses | ✅ |
| Silent distress key: sounds like a normal ending, protects the heir, alerts safety and central staff | ✅ 🟠 operator then sees "protected" |
| Press 8 withdraws consent | ✅ |
| Spoken answers wait for a central reviewer | ✅ (speech-to-text ❌) |
| Sarvam recordings made in advance (script) | 🟡 never run |
| Keypad call inside the desk | ✅ practice mode only |
| "Try the call yourself" on the opening page (stores nothing) | ✅ |
| Non-English wording reviewed by native speakers | ❌ |

### 5.6 Statements and objections
| Feature | Status |
|---|---|
| Versions, never edited; receipt code | ✅ |
| Tamper-evident log with signed heads and proofs | ✅ (local key, not a cloud key service) |
| "I don't want my share" held, marked no legal effect, needs a second private contact | ✅ |
| In-person "all correct" needs heir code or named referee **and** a second person | ✅ |
| In-person dispute counts at once | ✅ |
| Desk staff cannot overwrite an objection; central reviewer ends it with a reference, then a fresh confirmation is needed | ✅ |

### 5.7 Two-person decisions
Submit file (operator → reviewer); not reached, close flag, identity (operator → central); confirm visit (operator → reviewer or central); payment confirmation (two different people); operator pay audit (central). If facts change between proposal and confirmation, it is refused. 🟠 One admin can create both accounts.

### 5.8 Stop, referrals, data rights
| Feature | Status |
|---|---|
| Freeze and unfreeze (reviewer, DLSA, safety) | ✅ |
| Holds: watchlist match, fraud report, family-tree mismatch, review-flow rejection. Central or safety can release | ✅ |
| Referrals with heir consent | ✅ |
| Data requests: see, correct, erase | ✅ |
| Grievances | ✅ |
| Reach report and anomaly list | ✅ |
| Audit log | ✅ |

### 5.9 Land and survey (Land & price tab)
| Feature | Status |
|---|---|
| A.GG.AA arithmetic; RTC against Akarband; lower figure as legal extent | ✅ |
| Kharab A at 25%, Kharab B as nothing | ✅ |
| 12.5-gunta rule; survey route (Phodi, Mojini, Durasti) | ✅ |
| e-Swathu Form 9/11A against 11B | ✅ |
| Parcel drawing and 3D colour bands; ULPIN, FRUITS ID, GPS pin fields | ✅ |
| Live Bhoomi, Kaveri, Mojini or e-Swathu connection | ❌ staff type what the record says |

### 5.10 Filing readiness
| Feature | Status |
|---|---|
| Papers: death certificate(s), tree affidavit, ID seen, signed RTC, mutation extracts, mother deed, 11E sketch, tree attestation, encumbrance certificate (13+ years) | ✅ |
| Office steps: village officer, Form 12, Form 21 notice, revenue inspector, Tahsildar order | ✅ recorded, not fetched; no day counting |
| Family-tree certificate count differs from declared family → file held | ✅ |
| Certificate checked with the office | ❌ |
| Defects that block all figures: civil suit, claimed will, un-regranted Inam, Gomala, Bagair hukum | ✅ |
| Warnings: tenancy bar, undivided paiki, conversion needed, PTCL grant, B kharab | ✅ |

### 5.11 Price and loan readiness
| Feature | Status |
|---|---|
| Range (forced sale 70%, realisable 85%, after defects), itemised deductions, safe loan ceiling, confidence 15–95, lender route advice | ✅ labelled advisory |
| Hard block on dispute, open hold or title defect | ✅ |
| Guidance value typed with its source; no built-in rate table | ✅ by design |
| Warnings: farm loan ≤ ₹2 lakh needs no land security; SARFAESI bar; CERSAI; under-reported prices; appraiser decides; advocate report | ✅ |
| Transfer cost shown above ₹45 lakh (7.65%) | ✅ |
| Buyout shares and family deed duties | ✅ |
| Second person approves price inputs | ❌ |
| Older comparable-sales range (server) | 🔵 partly shown on the Checks tab |
| Loan first-step and sale checks | ✅ |

### 5.12 Record scanning and documents
| Feature | Status |
|---|---|
| Black out Aadhaar digits and QR in the browser before upload | ✅ (manual boxes) |
| Server masks any 12-digit run | ✅ |
| Text reading with Gemini | 🟡 no key set |
| Sarvam Document AI | ❌ |
| Staff confirm values; differences from declared family flagged; picture not stored | ✅ |
| Older source and evidence import with OCR | 🟠 local only; off online |

### 5.13 Sealed printable packs
| Pack | For | Status |
|---|---|---|
| A | Village office | ✅ |
| B | Bank readiness | ✅ |
| C | DLSA / Section 136(2) appeal | ✅ |
| Exception pack | Bank's panel advocate | ✅ |
| Postal notice (Kannada + English) | Heir | ✅ (no receipt upload) |
| VA packet PDF (older) | Village officer | ✅ |

The first five carry a SHA-256 chain, QR code, BSA s.63(4) Part A/B annex with blank signature and device fields, identity label per heir and printed limits. 🟠 The public seal check shows the file as it was when sealed, not later disputes.

### 5.14 After submission
| Feature | Status |
|---|---|
| All heirs alerted together | 🧪 |
| Watchers told of official dates, outcomes, charges; date stored as printed | ✅ (sending 🧪) |
| Post-mutation check: heirs left off the official record raise an alert and appeal pack | ✅ |
| Public case index | ✅ |

### 5.15 Money
| Item | Value | Status |
|---|---|---|
| Tiers | ₹299 (99+200), ₹499 (149+350), ₹999 bank pack, ₹120 government counter | ✅ recorded |
| UPI link and QR | | 🟡 no UPI ID set; practice placeholder |
| Confirmation | Two different people, same reference | ✅ (no bank check) |
| Protection fund | 10% | ✅ ledger only |
| Operator pay | ₹35 base, ₹50 bonus after audit, ₹500 verified fraud report; about 1 in 10 sampled | ✅ ledger only |
| Outreach waits for payment | Off unless switched on | ✅ |
| Razorpay desk fee (older) | | 🧪 |
| Real money moved | | ❌ none |

**Open contradiction:** screen text says families never pay; the tiers were designed to charge the applicant.

### 5.16 Family page ("My family's land")
| Feature | Status |
|---|---|
| Six-digit code by phone; used once, 10 minutes, 3 a day, 5 tries; 15-minute session | ✅ |
| Same reply for unknown numbers | ✅ |
| Own status and answers, counts only, open items; read aloud; Kannada and English | ✅ |
| Report missing person, wrong detail, or object (can hold, never confirm) | ✅ |
| Rights notes and legal aid | ✅ |
| Real code calls | 🟡 needs Twilio; a trial rings listed numbers only |
| Protected heirs excluded | ✅ |

### 5.17 Watchlist
Free survey-number subscription; number encrypted; a match holds the file and sends a message. ✅ matching · 🧪 message · 🟠 subscriber not verified · ❌ six-month check.

---

## 6. AI agents (Lyzr Agent Studio)

| Agent | Job | Knowledge base | Status |
|---|---|---|---|
| File explainer | Why a file is incomplete, next steps | no | ✅ seen live |
| Gap finder (objector) | Heirs or records possibly left out | no | 🟡 |
| Record cross-checker | Records against declared family | no | ✅ one live test |
| Family and legal gaps | Missed branches and papers | yes | ✅ one live test |
| Voice triage | Sort a spoken answer (central reviewer) | no | ✅ one live test |
| Village officer and bank objector | Rejection reasons | yes | ✅ one live test |
| Price explainer | Explain computed figures | yes | ✅ one live test |
| Resolution guide | Status and fair next step, DLSA or mediation | yes | ✅ one live test |
| Referral drafter, record reader, script checker (older) | | | 🔵 practice stand-ins |
| Lyzr SuperFlow (submission review) | Objector → explainer → human approval | | 🟠 callbacks built; flow not drawn |
| Planning agent that chooses and takes the next step | | | ❌ |

The "one live test" used made-up token data and checked that the answer fits the required format, not that the advice is right.

**Guards:** suggestions only, a person accepts or rejects; no names or numbers sent; strict answer format; banned phrases rejected; price explainer cannot invent figures; per-case and daily limits; cache for repeats. Lyzr Responsible AI policy and spend limits: not confirmed. 50-run adversarial script: never run.

Knowledge base: nine notes (Pouthi Khata; Hindu succession; Muslim, Christian and minors; RTC and survey; PTCL; bank routes; stamp duty; evidence, privacy and mediation; fraud signs). Written from the specification; **not legally verified**.

**Fixed rules, not AI,** decide contacts, readiness, survey arithmetic, prices, blocks and legal gates.

---

## 7. Screens

- **Opening page:** 3D countryside (river, hills, trees, crops, birds, dawn/day/dusk/night, clickable fields), scroll story, call-the-family demonstration, try-the-call, sign-in, links.
- **Desk:** side menu; Review queue, Cases, Freeze, Admin, Data requests, Grievances, Report, Call scripts.
- **Case tabs:** Overview, Family, Documents, Heirs & contacts, Outreach, Statements, Submit, Alerts, Checks (sell or borrow files), Land & price, Scan records, Fees, Dossiers, Suggestions.
- **Public:** My family's land, Help, Watch my land, Verify a seal, Case index, Check a message, Log transparency, Land law, Privacy.
- Kannada (default) and English; dark and light; nature colours; phone layout. 🟠 Light mode on newer screens and a real phone: not checked.

## 8. Technology

| Part | Used |
|---|---|
| Web | React 19, Vite 8, TypeScript, three.js, hand-written CSS, `qrcode` |
| Server | Node 24, Fastify, strict TypeScript |
| Data and sign-in | Firebase Firestore and Authentication (project `lira-land`) |
| AI | Lyzr Agent Studio |
| Voice | Twilio or Bolna; Sarvam voices |
| Hosting plan | Render free web service (`render.yaml`) — **not deployed** |

Layout: `apps/api` (server), `apps/desk-web` (web server, port 4310), `apps/mock-phone`, `packages/contracts`, `packages/domain` (rules; `v2` holds land, filing, gates, documents, money, seal), `packages/firebase`, `frontend/src`, `scripts`, `tests`, `docs`.

**Modes:** *practice* (`desk:web`: emulators, fake phone and payments, data lost on restart) and *live fictional* (`desk:cloud`: your Firebase and Lyzr, on your laptop). A mode for real applicants exists but needs approvals the app enforces; it has not been used.

**Data stored:** members; cases with revisions, persons, family answers, attempts, statements, flags, freezes, approvals, holds, documents, visit checks, safety alerts, post-mutation checks, AI suggestions, land/filing/price records; contact vault; do-not-contact list; audit; AI calls, cache and budgets; parcels; watchlist; payment ledger; operator payouts; neutral fund; outreach jobs; family-page codes and sessions; public seal records; public index; transparency log.

**Security:** direct client database access denied by rules; role checks in the server; host and origin allow-lists; rate limits; signed webhooks; encrypted numbers; masked Aadhaar; no bulk export.

## 9. Settings (names only; values go in `.env`)

- Core: `LIRA_MODE`, `FIREBASE_PROJECT_ID`, `LIRA_APPROVED_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `LIRA_HOST`, `LIRA_PORT`, `LIRA_HOST_ALLOWLIST`, `LIRA_ORIGIN_ALLOWLIST`, `LIRA_CURSOR_SECRET`
- AI: `LIRA_AI_SYNTHETIC_LIVE`, `LIRA_LYZR_API_KEY`, `LIRA_LYZR_AGENT_*`, `LIRA_LYZR_KB_VERSION`, `LIRA_AI_MAX_CALLS_PER_CASE`, `LIRA_AI_MAX_CALLS_PER_DAY`
- Calls: `LIRA_TWILIO_*`, `LIRA_BOLNA_*`, `LIRA_SARVAM_API_KEY`, `LIRA_PUBLIC_URL`
- Upgrades: `LIRA_CRON_SECRET`, `LIRA_OCR_GEMINI_KEY`, `LIRA_OCR_MODEL`, `LIRA_UPI_VPA`, `LIRA_UPI_PAYEE_NAME`, `LIRA_REQUIRE_RETAINER`, `LIRA_SUPERFLOW_WEBHOOK_URL`, `LIRA_SUPERFLOW_SECRET`, `LIRA_LYZR_CALLBACK_SECRET`

## 10. Testing

| Suite | Result on 12 December |
|---|---|
| Unit and API | 85 pass |
| End to end | 4 pass |
| Integration | 9 pass |
| Security rules | 1 pass (earlier in the day) |
| Type check, lint, build | clean |
| GitHub automatic checks | **not confirmed** |
| Full real phone flow, real SMS, real payment, real users | none |

## 11. Known weaknesses

1. Not deployed; no public link.
2. A friend's phone can be given as an heir's.
3. An omitted heir is caught only if someone enters the tree certificate, another heir says so, or the watchlist matches.
4. Certificates are never checked with government records.
5. Price inputs are typed by one person.
6. Staff can collude.
7. One admin can make both "two people".
8. Watchlist subscribers are unverified.
9. After the distress key the operator sees "protected".
10. The seal check does not show later disputes.
11. SMS is never sent.
12. Scheduling needs an outside cron.
13. Agents act only when a button is pressed.
14. No user, bank or office has validated it.
15. Legal statements and translations are unreviewed.
16. Cases made earlier on live Firebase may show "heard" from the old fake phone.
17. Keys pasted into chat should be replaced.

## 12. Not built

Sarvam document reading · speech-to-text · real SMS with TRAI template IDs · guardian consent step on the call · watchlist six-month check · postal receipt upload · approving the Lyzr flow from LiRA · guidance-rate table · Firebase Hosting · planning agent · bank reply screen · price-input approval · identity proof before a phone answer counts · consent receipts · geotagged photos · official Bhoomi, ULI or FRUITS link · licence file.

## 13. Still to set up

Render account and deploy · Twilio number and verified phones · free cron job · SuperFlow in Lyzr · Google AI key (optional) · UPI ID (optional) · Lyzr safety policy and spend limits · new keys.

## 14. Running it

From the `backend` folder, one at a time, then open http://127.0.0.1:4310.

```powershell
npm.cmd run desk:web
```

```powershell
npm.cmd run desk:cloud
```

Sample files in practice mode: `node scripts/seed-parcels.mjs` (Mandya, Tumakuru, Kalaburagi, Kolar, Hassan; the rates are sample numbers).

Code: https://github.com/likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA

## Appendix: every server route

`O` = `/v1/orgs/{org}`, `C` = `/cases/{case}`.

**Public:** GET `/v1/health/live`, `/v1/health/ready`, `/v1/public/help/{locality}`, `/v1/public/guidance/{locality}`, `/v1/public/land-law/{state}`, `/v1/public/jurisdictions`, `/v1/public/jurisdictions/{state}`, `/v1/public/index`, `/v1/public/verify-head/{size}`, `/v1/public/verify/{hash}` · POST `/v1/public/my-land/{code,open,concern}`, `/v1/public/watchlist`

**Webhooks and internal:** POST `/v1/telephony/{provider}/{gather,status,inbound,readback}`, `/v1/sms/{provider}/status`, `/v1/internal/tasks`, `/v1/internal/jobs/tree-head`, `/v1/payments/razorpay/webhook`, `/v1/webhooks/lyzr/{superflow-resolved,superflow-fraud-hold}`. Desk server also: `/desk/{login,reset,staff,calls,calls/sync}`, `/desk/twilio/*`, `/v1/internal/cron/tick`, `/api/health`

**Organisation:** GET `O/me`, `O/cases`, `O/jobs/{id}`, `O/packs`, `O/packs/{id}/versions/{v}`, `O/sandbox/inbox`, `O/log/heads/latest`, `O/log/proof/{leaf}`, `O/dsr/{id}`, `O/ops/metrics`, `O/ops/anomalies`, `O/scripts`, `O/audit` · POST `O/cases`, `O/packs`, `O/packs/{id}/versions/{v}/publish`, `O/sandbox/inbox/{id}/ack`, `O/log/heads`, `O/log/witness`, `O/dsr`, `O/dsr/{id}/close`, `O/grievances`, `O/scripts`, `O/scripts/{id}/publish`, `O/retention/runs`, `O/retention/audit` · PATCH `O/members/{uid}`

**Case (under `O/C`):**
- Core: GET and PATCH the case; POST `close`, `withdraw`, `assign`, `recompute`; GET `readiness`, `timeline`, `alerts`, `records`, `approvals`, `findings`, `checklist`, `explanation`
- Evidence: POST `sources/fixture`, `sources/manual`, `sources/import`, `facts/review`; GET `sources`, `sources/{id}`
- Older price and proposals: POST `comparables`, `comparables/{id}/review`, `price-range/evaluate`, `agent-runs`, `proposals`, `proposals/{id}/decision`, `approved-actions/{id}/enqueue`, `packets`, `events/official`, `events/{id}/verify`, `reminders`; GET `price-ranges/{id}`, `agent-runs/{id}`, `proposals/{id}`, `actions/{id}`, `packets/{id}`, `packets/{id}/peek`, `packets/{id}/pdf`
- Family and contacts: POST `family/intake`, `family/add`, `family/answers`, `rules/run`, `persons/{id}/{sibling-list,death-claim,contacts,protect,opt-out,not-reached,identity,withdraw-objection,simulate-call}`, `flags/{id}/close`, `simulate-step`; GET `rules`, `persons`, `persons/{id}`, `persons/{id}/{contacts,statements}`
- Outreach and statements: POST `outreach/start`, `attempts/{id}/visit`, `statements/in-person`, `statements/{id}/confirm-visit`, `statements/{id}/spoken-review`; GET `outreach`
- Outcome: POST `submit-to-va`, `freeze`, `unfreeze`, `referrals`, `watches`, `official-alerts`, `official-outcome`, `sell-checks`; GET `evidence-pack`, `va-packet/pdf`, `alert-outbox`, `borrow/first-step`, `sell-checks`
- Upgrades: GET `upgrades`, `safety-alerts`, `money`, `payments`, `ledger`, `ai-suggestions`; POST `land-profile`, `spatial`, `filing`, `price`, `documents/ocr`, `documents`, `holds/{id}/release`, `dossiers/{vao-pouthi,bank-collateral,dlsa-appeal,postal,advocate-exception}`, `payments`, `payments/{upi-intent,confirm,neutral-override}`, `payouts/{id}/audit`, `fraud-flag`, `ledger/accrue`, `ai-suggestions`, `ai-suggestions/{id}/decision`, `agents`
