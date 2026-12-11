# LIRA backend build spec v2 (aligned to the Final PRD)

Date: 11 December 2026
Repo: `likithkumarmv/LOCATE-INFORM-RECORD-ALERT--LIRA` (commit `62b5305`, plus CI fix branch `fix/ci-e2e-linux`)
Source of truth for product rules: **LIRA Final PRD** ("Tell every heir before the khata moves"). Feature IDs below (L, I, R, A, S, B, G, P, T) are the PRD's IDs.

---

## 0. How to use this file in Claude Code

Put this file in the repo as `docs/BUILD_SPEC_V2.md`, then paste the prompt below into Claude Code.

```text
Read docs/BUILD_SPEC_V2.md fully before changing anything. It is the build spec for LIRA v2.
Work milestone by milestone (Section 12). For each milestone:
1. Read the existing code it touches first. Keep the current style: strict TypeScript, pure functions
   in packages/domain, TypeBox schemas in packages/contracts, Fastify routes in apps/api, Firestore
   access only through the Store port.
2. Implement the milestone, including its fake adapters for EMULATOR mode.
3. Add the listed acceptance tests (T-numbers) and keep every existing test green
   (lint, typecheck, test, test:rules, test:integration, test:e2e).
4. Regenerate packages/contracts/openapi.json.
5. Stop and summarise what changed, what is left, and any spec conflict you found.
Never enable a live provider, never add a real API key, and never relax an invariant in Section 2
to make a test pass. If the spec is unclear, ask before guessing.
```

---

## 1. What changes, in one table

Your backend today is **document-centric**: a case, its sources, facts, comparables, a price range, approvals, packets, sandbox office, alerts. The Final PRD makes LIRA **heir-centric**: every person who may be an heir becomes a first-class record that is located, contacted privately, recorded honestly and watched for. Most new work is in that layer.

| Area | Built today | Final PRD requires | Change |
|---|---|---|---|
| Core unit | Case + documents | Case + **people (possible heirs)** + parcels | New `persons`, `parcels`, family graph |
| Locate | OCR, exact parcel/extent comparison | + Aadhaar masking at capture, over-inclusive rules checker, open questions, unprimed sibling listing, death-claim check, number provenance, land-type flags | New domain modules; masking in importer |
| Inform | Bilingual checklist for the family | Private, direct contact with **every heir** before filing; heads-up SMS; callbacks; in-person lane; protected mode; opt-out; objection help | New outreach engine, telephony + SMS ports, mock phone |
| Record | Versioned revisions, reviewer approval, A4 packet | + heir statements, against-interest rule, identity tiers, consent artefacts, **tamper-evident Merkle log**, SMS receipt codes, read-back | New statements, consents, transparency log, KMS signing |
| Alert | Reminders, verified official events, mock office replies | + every heir is a watcher, stage/name/charge watch, outcome-vs-file diff, same-day official date to all, stop button | New watchers, alert outbox, freeze |
| Readiness | Stages up to `ISSUED_ADVISORY` | File is **INCOMPLETE** while any heir is not reached, pending or disputed | New readiness gate, packet variants |
| Valuation | "Valuation", min–max / P10–P90 | Renamed **indicative registered-price range**; CV shown; guidance-value bias label; abstain if any heir unreached | Rename routes, types, wording |
| Borrow | Generic lender enquiry | Ask loan amount first; ≤ ₹2 lakh farm loan skips land packet | New first step |
| Sell | Compare records | + PTCL/grant land, ceiling, s.80, s.6C, minors, RCCMS checks | Pack-driven checklist |
| AI | Gemini + Lyzr, one fixture call, EMULATOR only | Lyzr as the agent platform for **5 advisory agents**, server-side gateway, redaction, schema validation, never on real data until DPA and residency are confirmed | Rewrite `lyzr.ts` into a gateway |
| Money | None | Applicant fixed fee up front (digital), neutral payer for outreach, operator pay per verified visit | New payments + ledger (no effect on outreach) |
| Infra | Emulators, Firestore rules deny-all | Paid India region (asia-south1), KMS, Secret Manager, Cloud Run, Cloud Tasks | New deploy profile |
| Quantum lab | Separate experiment | Off the critical path | Leave as is; exclude from pilot builds |

---

## 2. Invariants (enforce in code and tests)

These come from the PRD's "never" list. Put each one in a pure guard function in `packages/domain/invariants.ts` and call it from every route that could break it. Each has a test.

| # | Invariant | Where enforced | Tests |
|---|---|---|---|
| V1 | No output states an individual share or excludes a person. The rules checker returns only "people to contact" and "open questions". | `succession.ts` return type has no share/exclude fields | T40 |
| V2 | A contact attempt is never "informed". Only a completed readback (call or in person) sets `heard=true`. | `outreach.ts` state machine | T38, T56 |
| V3 | A file with any heir `NOT_REACHED`, `PENDING_PRIVATE_CONFIRMATION`, `DISPUTED` or `OBJECTION_PENDING` is `INCOMPLETE`. A "complete" packet is refused. | `readiness.ts` | T38, T39 |
| V4 | No script asks "do you agree to the transfer" or "do you claim your share". | Script linter at template publish | T46 |
| V5 | Any against-interest answer is held as `PENDING_PRIVATE_CONFIRMATION` until a second private contact. | `statements.ts` | T43, T49 |
| V6 | Relinquishment is never accepted by phone. "I don't want my share" is logged as no legal effect. | `statements.ts` | T45 |
| V7 | The applicant can never read, edit, stop or hear another heir's contact or answer. | Role + field projection | T50, T74 |
| V8 | A protected heir's contact, town, delivery status, who answered and whether a number worked are never shown to anyone except authorised central staff. | `protected.ts` projection | T50, T51 |
| V9 | Before consent: at most 1 SMS + 2 pushed calls per heir. After that, heir-initiated callbacks only. | `contactGuard()` | T63 |
| V10 | Opt-out stops all LIRA contact to that number across all cases for at least 90 days; the heir stays listed as `DECLINED_CONTACT`. | DNC list (salted hash) | T64 |
| V11 | No full Aadhaar number is stored anywhere. Masked to last 4 digits before OCR text or image is persisted. | `evidence/redact.ts` | T61 |
| V12 | No legal deadline is computed. Alerts quote the official printed date only. | Alert templates | T66 |
| V13 | No price output uses the words "valuation", "valuer" or "market value". | Wording lint on packet render | T73 |
| V14 | No price range while any heir is unreached or a dispute is open. | `priceRange.ts` | T71 |
| V15 | Marking a heir "not reached", closing a missing-heir flag, or accepting an identity check needs two different humans (operator + central reviewer). | Approval rule | T77 |
| V16 | No real personal data reaches any AI provider unless `LIRA_AI_REAL_DATA_APPROVED` gate is satisfied (Section 7.4). Protected heirs and phone numbers never reach AI at all. | `aiGateway` | T81 |
| V17 | The applicant's price never depends on heir count, attempts, outcome or delivery. Payment state never changes outreach. | `payments.ts` has no import into outreach | T75, T76 |
| V18 | Statements are never edited. Corrections are new versions; each version is a new log leaf. | Store layer | T58 |
| V19 | Every exported page footer: "Not a title certificate. Not legal notice. Information, not legal advice." | Packet renderer | T80 |
| V20 | Mediation referral is blocked if any heir is unreached or a minor is involved. | `referrals.ts` | T53, T54 |

---

## 3. Target architecture

```text
 Service-centre desk (local)                 Google Cloud, asia-south1 (Mumbai)
 ┌─────────────────────────┐   HTTPS   ┌───────────────────────────────────────────────┐
 │ desk-cli / future client │ ───────► │ Cloud Run: apps/api (Fastify)                  │
 │ local OCR + redaction    │          │  ├─ Firebase Auth (staff)                      │
 │ originals never leave    │          │  ├─ Firestore (Native, asia-south1)            │
 └─────────────────────────┘          │  ├─ Cloud Tasks: outreach ladder, callbacks    │
                                       │  ├─ Cloud Scheduler: daily tree head, watchman │
 Heirs' phones                         │  ├─ Secret Manager: all keys                   │
 ┌──────────┐  voice/SMS  ┌─────────┐  │  ├─ Cloud KMS: log signing + data keys         │
 │ basic    │ ◄────────── │ CPaaS   │◄─┤  └─ Cloud Logging / Monitoring / Audit logs    │
 │ phone    │ ──────────► │ (Exotel │──►  webhooks: /v1/telephony/...                   │
 └──────────┘ missed call │ /Plivo) │  └───────────────────────────────────────────────┘
                          └─────────┘        │ outbound, allowlisted only
                                             ▼
          Lyzr (advisory agents) · Sarvam (prompt audio) · Razorpay (applicant fee)
          Log witnesses (public GitHub repo + partner endpoints)
```

### 3.1 Run modes (extend `apps/api/config.ts`)

| Mode | Data | Providers | Use |
|---|---|---|---|
| `EMULATOR` | Fictional fixtures | All fakes, including new `apps/mock-phone` | Local dev, CI, demo |
| `HOSTED_FIXTURE` | Fictional fixtures | Fakes; Lyzr/Gemini on fixtures only if approved | Hosted demo for judges |
| `FIELD_DISCOVERY` **(new)** | Real, 20–30 cases | Telephony/SMS **off** by default; operator-led contact; Lyzr only with gate | PRD "FD" phase |
| `AUTHORIZED_DESK` | Real | Live telephony/SMS only if every gate in Section 9.3 passes | P1 pilot |
| `LAB` | Synthetic | Quantum lab only | Unchanged |

Keep the current behaviour that a misconfigured mode **fails at startup**. Replace the blanket `ENABLE_REAL_CONNECTORS` block with **per-integration gates** (Section 9.3), each requiring a reviewed approval file.

---

## 4. Data model changes (Firestore)

All new collections live under `orgs/{org}`. Server-only access stays (keep `firestore.rules` deny-all). Use random 128-bit IDs (no sequential IDs).

### 4.1 New and changed types (`packages/contracts/model.ts`)

```ts
// ---------- People ----------
export const contactStatuses = [
  "NOT_STARTED", "IN_PROGRESS",
  "HEARD_CONFIRMED", "HEARD_DISPUTED", "HEARD_NOT_CONFIRMED",
  "PENDING_PRIVATE_CONFIRMATION", "DECLINED_CONTACT",
  "NOT_REACHED_NOT_INFORMED", "OBJECTION_PENDING",
] as const;
export const identityTiers = ["NONE", "TIER_A_HANDSET", "TIER_A_SHARED_PHONE", "TIER_B_IN_PERSON", "TIER_B_REFEREE", "TIER_C_AADHAAR"] as const;
export const claimLabels = ["REVIEWED_FACT", "REPORTED_CLAIM", "UNKNOWN", "OFFICIAL_OUTCOME"] as const;

export interface Person {
  id: string;
  displayToken: string;            // "H3" style token; real name kept in encrypted vault
  relationToDeceased: { label: string; claim: ClaimLabel; evidence: Pointer[] }; // "daughter", reported/evidenced
  branchOf?: string;               // personId of predeceased parent (s.10 Rule 3 / s.15 branches)
  sexReported?: "F" | "M" | "OTHER" | "UNKNOWN";
  alive: { state: "ALIVE" | "REPORTED_DECEASED" | "DEATH_VERIFIED" | "UNKNOWN"; claimBy?: string; evidence?: Pointer[] };
  minor: boolean; guardianPersonId?: string; guardianConflict: boolean;
  isApplicant: boolean;
  protected: boolean;              // S03
  language: "kn" | "en" | "ta" | "te" | "mr" | "ur" | "tcy" | "kok" | "lmn" | "OTHER";
  channelPlan: "IN_PERSON_DAY0" | "LIVE_CALL_FIRST" | "IVR_OK";       // I02
  contactStatus: ContactStatus;
  identityTier: IdentityTier;
  heardAt?: string;                // set only by a completed readback (V2)
  consentId?: string;              // R09
  dnc: boolean;                    // V10
  flags: PersonFlag[];             // missing-heir, single-source number, same-day confirmation...
  version: number;
}

// ---------- Contact vault (separate collection, encrypted) ----------
export interface ContactPoint {
  id: string; personId: string; caseId: string;
  kind: "MOBILE" | "LANDLINE" | "WHATSAPP" | "POSTAL" | "EMAIL";
  cipher: string;                  // AES-256-GCM, DEK wrapped by Cloud KMS
  lookupHmac: string;              // HMAC-SHA256(pepper, E.164) for dedupe/DNC/blocks
  provenance: { source: "HEIR_OWN_DOC" | "NON_APPLICANT_HEIR" | "APPLICANT" | "OPERATOR_ENTRY" | "HEIR_SELF"; byPersonId?: string; at: string }[];
  counts: boolean;                 // L11: two non-applicant sources or heir's own document
  blocked: boolean; blockReason?: "APPLICANT_NUMBER" | "OPERATOR_NUMBER" | "CENTRE_NUMBER" | "DNC";
  registeredForReadback: boolean;  // R07
}

// ---------- Outreach ----------
export interface ContactAttempt {
  id: string; personId: string; channel: "SMS_HEADSUP" | "SMS_INFO" | "PUSH_CALL" | "CALLBACK" | "IN_PERSON" | "LETTER" | "OPERATOR_CALL";
  preConsent: boolean;             // counts toward V9
  scheduledAt: string; startedAt?: string; endedAt?: string;
  providerRefHash?: string;        // hash of call SID / message ID, never raw
  outcome: "QUEUED" | "NO_ANSWER" | "BUSY" | "FAILED" | "ANSWERED_ABANDONED" | "PRESSED_9_LATER" | "SAFE_CODE_FAIL"
         | "READBACK_COMPLETE" | "DELIVERED" | "UNDELIVERED" | "VISIT_DONE" | "VISIT_NOT_FOUND";
  visit?: { operatorUid: string; geoHash: string; photoSha256: string; heirCodeOk: boolean }; // B05 proof
}

// ---------- Statements (Record) ----------
export interface Statement {
  id: string; personId: string; caseId: string; version: number; prevLeafHash?: string;
  channel: "CALL" | "CALLBACK" | "IN_PERSON";
  itemsRead: { code: string; textSha256: string; audioPromptId?: string }[];
  answers: { itemCode: string; mode: "DTMF" | "SPOKEN" | "IN_PERSON"; value: "YES" | "NO" | "MISSING_PERSON" | "WRONG" | "DISPUTE" | "NONE";
             spokenReview?: { reviewer: string; at: string } }[];
  againstInterest: boolean;        // V5
  status: "RECORDED" | "PENDING_PRIVATE_CONFIRMATION" | "PENDING_SPOKEN_REVIEW" | "SUPERSEDED";
  noLegalEffectNote?: boolean;     // V6
  identityTierAtTime: IdentityTier;
  leafIndex: number; leafHash: string; receiptCodeHmac: string;     // R06/R07
  createdAt: string;
}
export interface ConsentArtefact {               // R09
  id: string; personId: string; purpose: string; dataItems: string[]; recipients: ("VA" | "DLSA" | "TAHSILDAR" | "LENDER")[];
  validUntil: string; givenVia: "CALL" | "IN_PERSON"; revokedAt?: string; leafIndex: number;
}

// ---------- Transparency log ----------
export interface LogLeaf { index: number; leafHash: string; kind: "STATEMENT" | "CONSENT" | "FREEZE" | "FILE_SUBMITTED" | "OUTCOME_DIFF" | "CORRECTION"; caseIdHash: string; at: string }
export interface TreeHead { size: number; rootHash: string; at: string; kmsKeyVersion: string; signature: string }
export interface WitnessReceipt { treeSize: number; witness: string; at: string; ok: boolean; detail?: string }

// ---------- Parcels and Alert ----------
export interface Parcel { id: string; ulpin?: string; surveyNumber: string; hissa?: string; village: string; taluk: string; landType: "PRIVATE" | "GRANT" | "PTCL" | "TRUST" | "GOVERNMENT" | "INSTITUTIONAL" | "UNKNOWN"; chargesKnown: ChargeRef[] }
export interface Watch { id: string; parcelId: string; personId: string; kinds: ("STAGE" | "NAME" | "CHARGE")[]; createdBy: "FILE" | "HEIR_REQUEST"; active: boolean }
export interface AlertDelivery { id: string; watchId: string; personId: string; template: string; officialDateText?: string; channel: "SMS" | "CALL" | "LETTER"; state: "QUEUED" | "SENT" | "FAILED" | "SUPPRESSED_PROTECTED" }
export interface Freeze { id: string; caseId: string; by: "HEIR" | "VA" | "DLSA" | "REVIEWER"; at: string; reasonCode: string; leafIndex: number; liftedAt?: string }

// ---------- Flags, referrals, grievances, money ----------
export interface Flag { id: string; kind: "POSSIBLE_MISSING_HEIR" | "SINGLE_SOURCE_NUMBER" | "SAME_DAY_FEMALE_CONFIRMATIONS" | "GRANT_OR_TRUST_LAND" | "LINEAGE_GAP" | "DEATH_CLAIM_UNVERIFIED" | "GUARDIAN_CONFLICT" | "EXISTING_CHARGE" | "PERSONAL_LAW_ROUTE";
  raisedBy: "RULES" | "OBJECTOR_AGENT" | "STAFF"; evidence: Pointer[]; closedBy?: [string, string]; closeReason?: string }
export interface Referral { id: string; personId: string; to: "DLSA" | "TAHSILDAR" | "RI" | "ADVOCATE_PANEL" | "ONE_STOP_CENTRE"; kind: "LEGAL_AID" | "OBJECTION_HELP" | "MEDIATION" | "PERSONAL_LAW_REVIEW"; consentId: string; state: "OFFERED" | "ACCEPTED" | "DONE" | "BLOCKED"; blockedReason?: "UNREACHED_HEIR" | "MINOR_INVOLVED" }
export interface Payment { id: string; caseId: string; layer: "B02_DESK"; amountPaise: string; provider: "RAZORPAY" | "FAKE"; providerRefHash: string; state: "CREATED" | "PAID" | "REFUNDED" | "WAIVED"; waiverReason?: "WOMAN_HEIR_OPENER" | "BPL" | "HEIR_WATCH" }
export interface LedgerEntry { id: string; payer: "NEUTRAL_FUND" | "APPLICANT"; operatorUid?: string; kind: "DESK_BASE" | "VERIFIED_VISIT" | "HEIR_REACHED_BONUS" | "LETTER" | "ESCALATION"; amountPaise: string; attemptId?: string }
```

Changed types:
- `Stage` gains `HEIR_DISCOVERY`, `OUTREACH`, `READY_FOR_VA`, `INCOMPLETE_FOR_VA`, `SUBMITTED_TO_VA`, `OBJECTION_PENDING`, `FROZEN`, `WATCHING`.
- `Valuation*` → `PriceRange*` with `label: "INDICATIVE_REGISTERED_PRICE_RANGE"`, `cvBasisPoints`, `guidanceValuePaise?`, `likelyBelowMarket: boolean`, reason `HEIR_UNREACHED` and `DISPUTE_OPEN` added (V13, V14).
- `CaseInput` gains `loanAmountPaise?` and `loanPurpose?: "AGRICULTURE" | "OTHER"` for borrow.
- `Role` gains `CENTRAL_REVIEWER`, `SAFETY_LEAD`, `DLSA_PARTNER` (read-limited), `WITNESS` (tree heads only). `MOCK_RECEIVER` stays for sandbox.
- `CaseEvent.kind` gains `OFFICIAL_NOTICE_DATE`, `BHOOMI_OUTCOME`, `CHARGE_DETECTED`.

### 4.2 Collections

```text
orgs/{org}/cases/{case}/persons/{person}
orgs/{org}/cases/{case}/parcels/{parcel}
orgs/{org}/cases/{case}/attempts/{attempt}
orgs/{org}/cases/{case}/statements/{statement}
orgs/{org}/cases/{case}/consents/{consent}
orgs/{org}/cases/{case}/flags/{flag}
orgs/{org}/cases/{case}/referrals/{referral}
orgs/{org}/cases/{case}/freezes/{freeze}
orgs/{org}/contactVault/{contactPoint}          // separate from land data (PRD 7.2)
orgs/{org}/dnc/{lookupHmac}                      // salted hash only
orgs/{org}/watches/{watch}
orgs/{org}/alertOutbox/{delivery}
orgs/{org}/log/leaves/{index}                    // zero-padded index
orgs/{org}/log/heads/{size}
orgs/{org}/log/witness/{treeSize_witness}
orgs/{org}/publicIndex/{entry}                   // I09: deceased name, village, notice date only
orgs/{org}/payments/{payment}
orgs/{org}/ledger/{entry}
orgs/{org}/grievances/{grievance}
orgs/{org}/incidents/{incident}
orgs/{org}/scripts/{scriptId}/versions/{v}       // reviewed IVR/SMS templates (V4)
```

Indexes: add composite indexes for `attempts(personId, scheduledAt)`, `persons(contactStatus)`, `alertOutbox(state, createdAt)`, `contactVault(lookupHmac)`.

---

## 5. Domain modules (pure, in `packages/domain`)

| Module | New/changed | What it does | PRD IDs |
|---|---|---|---|
| `succession.ts` | New | From a reported family graph + answers to open questions, returns `{ contactList: PersonRef[], openQuestions: QuestionCode[], routing: RouteCode[] }`. Over-inclusive: all Class I relatives, predeceased sons' **and daughters'** branches, all widows, second-marriage children; separate paths for a female deceased and non-Hindu families. **Build the Class I list from the gazette text of the Hindu Succession Act Schedule** (the father is not Class I). Never returns shares. | L03, L04, L14, V1 |
| `openQuestions.ts` | New | Fixed question codes: religion/personal law, sex of deceased, acquisition type, prior partition (registered/decreed/oral), death date vs 1956-06-17 / 1994-07-30 / 2005-09-09, each daughter alive on 2005-09-09 and married before 1994-07-30, will, remarriage/adoption, Muslim school and farmland rule. | L04 |
| `siblingCompare.ts` | New | Compares each heir's unprimed sibling list with the applicant list and documents (ration card count etc.). Raises `POSSIBLE_MISSING_HEIR`. | L05, L06, T42 |
| `deathClaim.ts` | New | A death report stays `REPORTED_DECEASED` until certificate verified **and** own number, spouse and children tried. Emits alert to all heirs. | L07, A07, T52 |
| `landType.ts` | New | Flags grant, darkhast, PTCL, trust, government, institutional land from source text/codes; lineage gap vs oldest RTC. | L08, T70 |
| `numberProvenance.ts` | New | `counts` only if two non-applicant sources or heir's own document; blocks applicant/operator/centre numbers. | L11, T43, T44 |
| `outreach.ts` | New | Deterministic ladder state machine per person (Section 5.1). | I01–I03, I11, I12, V2, V9 |
| `statements.ts` | New | Builds canonical statement; against-interest detection; "no legal effect" note; spoken answers held for review. | R01–R05, V5, V6 |
| `identity.ts` | New | Tier A/B/C rules; never KBV, voice or applicant selfie. | R08 |
| `translog.ts` | New | RFC 9162 Merkle hashing (leaf `SHA256(0x00‖d)`, node `SHA256(0x01‖l‖r)`), inclusion and consistency proofs, receipt code (Crockford base32, 9 chars + check char). | R06, R07 |
| `readiness.ts` | New | COMPLETE vs INCOMPLETE; L14 routing gate; same-day female confirmation gate; guardian conflict. | V3, T39, T41, T49, T53 |
| `alerts.ts` | New | Templates quote official date text only; protected suppression; outcome-vs-file diff. | A02, A05, A06, A09, A13, V12 |
| `priceRange.ts` | Renamed from `valuation.ts` | Keep the min–max / P10–P90 rules; add CV, guidance comparison (±10% ⇒ "likely below market"), abstain on unreached/dispute; lower bound first in render. | P01–P12, V13, V14, T71–T73 |
| `borrow.ts` | New | Loan amount first; agricultural ≤ ₹2,00,000 ⇒ collateral-free message, skip packet. | T69 |
| `sellChecks.ts` | New | Pack-driven checks: PTCL/grant, ceiling, s.80, s.6C preferential right, minors, RCCMS pending. Never "ready to sell" with a red flag. | T70 |
| `scriptLint.ts` | New | Rejects templates containing banned intents (agree/transfer/claim share/OTP/money); checks DPDP notice first; length within 2 Unicode SMS segments (≤ 134 chars). | V4, T46, T62 |
| `invariants.ts` | New | V1–V20 guards. | All |
| `guidance.ts`, `explain.ts`, `policy.ts` | Changed | Add heir status lines, INCOMPLETE banner, "not reached ≠ informed" text, footer (V19). | R03, T80 |

### 5.1 Outreach ladder (internal defaults; all configurable per pack)

```text
Day 0  (at family-tree stage, BEFORE the pouthi application — I01)
  - channelPlan = IN_PERSON_DAY0 for women, elderly, and anyone without own phone (I02):
      create IN_PERSON task (operator / ASHA / Anganwadi / DLSA paralegal; women-staffed option)
  - everyone else: LIVE_CALL_FIRST by operator from central system (never operator's own phone, S10)
Pre-consent cap (V9): max 1 SMS_INFO + 2 PUSH_CALL per person, ever, until consent.
  - SMS_HEADSUP 10 min before each PUSH_CALL (counts as the 1 SMS if it is the first)
  - pushed calls only inside the configured window (default 10:00–19:00 IST; verify against TRAI rules)
After cap: CALLBACK only (heir gives missed call → callback within 15 min, any time 08:00–21:00)
Day 2   one-way alternate-number request to other heirs (I11): never reveal outcome to them
Day 3   LETTER via Speed Post (operator books it; we store tracking hash only); protected: only heir-given address
Day 5+  IN_PERSON escalation if not yet heard
Close   NOT_REACHED_NOT_INFORMED needs two humans (V15). Cost cap reached ⇒ hand to neutral fund / VA notice,
        never mark not-reached for cost (T76).
Always  Opt-out (I12) ends everything; Press 9 = later, records nothing (S04); Press 0 = person later.
```

### 5.2 Call script structure (versioned templates in `scripts/`)

1. Safety-first opening (I04): who LIRA is; free; never asks money/OTP/PIN/Aadhaar/bank or to give up a share; "Press 9 not a good time"; "Press 0 for a person later"; DPDP notice (who, why, number source category, what is stored, how to refuse, grievance number); recording notice.
2. Optional safe code (S02) if the heir has set one.
3. Identity step (Tier A code by SMS if applicable).
4. Asset picture, identical for all heirs (I05).
5. Facts-only items, one at a time with readback (R01, I06): "These are the family members of [deceased]. Is anyone missing? Is anyone wrong?"
6. Dispute branch → objection help (I08): SMS with RI/Tahsildar contacts and takraru steps; operator escalation within 24 h; `OBJECTION_PENDING`.
7. Consent capture for recording, retention and alerts (R09).
8. Close: receipt SMS (R06) + DLSA free legal aid line for women, children, SC/ST.

Neutral wording on SMS to shared phones (I07): "Land record notice about [village]. Call [number]." No relative names.

---

## 6. API changes

Keep all existing conventions: Firebase token, role + case assignment, `Idempotency-Key`, `If-Match`, signed cursors, TypeBox schemas, OpenAPI.

### 6.1 New staff routes (`/v1/orgs/{org}/cases/{case}/...`)

| Method | Path | Purpose | Role |
|---|---|---|---|
| POST | `/family/intake` | Applicant's reported family graph (people tokens, relations, alive/dead claims) | OPERATOR |
| POST | `/family/answers` | Answers to open questions | OPERATOR |
| POST | `/rules/run` | Run succession checker → contact list, questions, routing | OPERATOR |
| GET | `/persons` · `/persons/{id}` | Projected view (applicant-safe vs staff vs central) | OPERATOR, REVIEWER, CENTRAL_REVIEWER |
| POST | `/persons/{id}/contacts` | Add contact point with provenance (number masked after entry, S11) | OPERATOR |
| POST | `/persons/{id}/protect` | Turn on protected mode | SAFETY_LEAD, CENTRAL_REVIEWER |
| POST | `/persons/{id}/sibling-list` | Record unprimed sibling list | OPERATOR |
| POST | `/persons/{id}/death-claim` | Record a death claim | OPERATOR |
| POST | `/outreach/start` | Start ladder for all persons | OPERATOR |
| GET | `/outreach` | Ladder state per person (masked) | OPERATOR, CENTRAL_REVIEWER |
| POST | `/attempts/{id}/visit` | Record in-person visit with geo-hash + photo hash | OPERATOR |
| POST | `/statements/{id}/spoken-review` | Human review of spoken answers (R02) | CENTRAL_REVIEWER |
| POST | `/statements/in-person` | Record in-person readback statement | OPERATOR |
| POST | `/persons/{id}/not-reached` | Propose not-reached (needs second human) | OPERATOR → CENTRAL_REVIEWER |
| POST | `/flags/{id}/close` | Two-person close (V15) | OPERATOR + CENTRAL_REVIEWER |
| POST | `/referrals` | Create DLSA / objection / advocate referral | OPERATOR |
| POST | `/freeze` · `/unfreeze` | Stop button (A12) | REVIEWER, DLSA_PARTNER, SAFETY_LEAD |
| GET | `/readiness` | COMPLETE / INCOMPLETE with reasons | OPERATOR |
| POST | `/submit-to-va` | Proposal → independent approval → `FILE_SUBMITTED` leaf + same-moment summary to all heirs (A05) | OPERATOR → REVIEWER |
| POST | `/price-range/evaluate` · GET `/price-ranges/{id}` | Renamed from valuation | REVIEWER |
| GET | `/evidence-pack` | BSA s.63 pack: statements + inclusion proofs + hashes (R11) | CENTRAL_REVIEWER |
| POST | `/payments` | Create B02 fixed fee link (no effect on outreach) | OPERATOR |

### 6.2 New org routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/orgs/{org}/log/heads/latest` · `/log/proof/{leaf}` | Tree head and inclusion proof |
| POST | `/v1/orgs/{org}/log/witness` | Witness posts its observed head (WITNESS role) |
| POST/GET | `/v1/orgs/{org}/scripts` | Stage and publish templates (two-person, lint V4) |
| GET | `/v1/orgs/{org}/dsr/{requestId}` · POST `/dsr` | DPDP rights: access, correction, erasure (erasure removes content, keeps salted leaf) |
| POST | `/v1/orgs/{org}/grievances` | Grievance intake from line or desk |
| GET | `/v1/orgs/{org}/ops/metrics` | Reach rates by sex, not-reached rate, complaint counts (no personal data) |

### 6.3 Provider webhooks (public, signature-verified, no Firebase token)

| Path | Source | Notes |
|---|---|---|
| `POST /v1/telephony/{provider}/status` | Call status callback | Verify provider signature or basic auth + secret path token; respond < 15 s, queue work |
| `POST /v1/telephony/{provider}/gather` | DTMF / IVR branch | Returns next prompt for the attempt token |
| `POST /v1/telephony/{provider}/inbound` | Missed calls (callback request, read-back, status line A10, opt-out) | Match caller by `lookupHmac` |
| `POST /v1/sms/{provider}/status` | DLR | Store outcome only |
| `POST /v1/payments/razorpay/webhook` | Payment events | Verify `X-Razorpay-Signature` |

### 6.4 Public routes (no login)

| Path | Purpose |
|---|---|
| `GET /v1/public/index?village=&q=` | I09 public case index: deceased name, village, official notice date. No heir data |
| `GET /v1/public/verify-head/{size}` | Anyone can fetch signed tree heads |
| Existing help, guidance, land-law, jurisdictions | Keep |

### 6.5 Removed or renamed

- `/valuation/evaluate`, `/valuations/:id` → `/price-range/evaluate`, `/price-ranges/:id` (keep old paths returning `410 GONE` for one release).
- Sandbox office stays for demo only; `submit-to-va` replaces it in `AUTHORIZED_DESK` as a **human-delivered** handoff (LIRA prints and logs; the VA flow is e-Pauti, not an API).

---

## 7. Integrations

Every integration sits behind a port in `packages/domain/ports.ts`, has a **fake** used in EMULATOR/CI, and a **live adapter** that only loads when its gate passes (Section 9.3).

### 7.1 Google Cloud and Firebase

| Item | Decision | Why |
|---|---|---|
| Plan | **Blaze** (pay-as-you-go) in a **new** project | PRD 7.2 requires paid tier, encryption, audit logging, backups |
| Region | **asia-south1 (Mumbai)** for Firestore, Cloud Run, Tasks, KMS, Secret Manager | India region. Firestore location cannot be changed after creation, so create it right the first time |
| Firestore | Native mode, deny-all rules (keep) | Server-only access |
| Auth | Firebase Auth for staff; enforce MFA for CENTRAL_REVIEWER, SAFETY_LEAD, ADMIN | Protected data access |
| Compute | Cloud Run (min 0, max per budget) | Simple, regional |
| Jobs | Cloud Tasks (ladder steps, callbacks, alert sends), Cloud Scheduler (daily tree head 23:55 IST, watchman jobs) | Deterministic timing |
| Secrets | Secret Manager; no keys in env files in hosted modes | Rotation, audit |
| Keys | Cloud KMS: `log-signing` (asymmetric EC P-256 SHA-256), `contact-dek` (symmetric, envelope for AES-GCM) | Operators/devs cannot sign leaves (PRD 7.2) |
| Pepper | Secret `lookup-pepper` for `lookupHmac` | DNC and dedupe without plain numbers |
| Logging | Cloud Audit Logs on (Data Access for Firestore, KMS, Secret Manager); app logs redact numbers | PRD 7.5 |
| Backups | Firestore scheduled backups; keep your AES-GCM export | PRD 7.5 |

Packages to add: `@google-cloud/kms`, `@google-cloud/secret-manager`, `@google-cloud/tasks`. Keep `firebase-admin`.

### 7.2 Telephony and SMS (Inform, Record, Alert)

| Item | Decision |
|---|---|
| Port | `TelephonyPort { startCall(attemptToken, scriptVersion), sendSms(templateId, vars, to), verifyWebhook(req) }` |
| Primary candidate | **Exotel** (India-native; India accounts use `api.in.exotel.com`; Connect-to-Flow API with `StatusCallback`; DLT entity/template IDs mandatory for SMS) |
| Fallback candidate | **Plivo** (XML-driven dynamic IVR with digit gathering; ₹0.38/min India per PRD research) |
| Choice | Decide after field test FD-4 (pick-up rate, Kannada audio quality, dynamic prompt support). Build both adapters behind one port only if time allows; otherwise build Exotel first |
| Caller ID | One fixed, published number; seek government/DLSA co-channel; register "LIRA" trade name for CNAP |
| SMS | DLT-registered Kannada (Unicode) templates, ≤ 2 segments, `-S`/`-T` header; every SMS has opt-out |
| Never | Operators' personal SIMs; paid speech recognition by default; raw numbers in logs |
| Fake | New `apps/mock-phone`: simulates heirs (answer, no answer, press 9, wrong safe code, dispute, hang-up after readback, spoken yes) driven by fixture personas |

### 7.3 Voice prompts (Kannada and taluk languages)

| Item | Decision |
|---|---|
| Static prompts | Recorded or generated **once**, reviewed by the Kannada reviewer, frozen as audio files with IDs in `scripts/` |
| Generator | **Sarvam Bulbul** text-to-speech (Kannada supported; ~₹30 per 10,000 characters for v3) for draft prompt audio; regional voices where available |
| Dynamic parts | Village and deceased name only. Pre-generate per case at intake and cache; never synthesise phone numbers or other heirs' names |
| Spoken answers | Recorded; **human review decides** (R02). Optional Sarvam speech-to-text as a reviewer aid only, behind its own gate |
| Port | `VoicePort { synth(textId, lang, voice) → audioId }` with a fake that returns silence files |

### 7.4 Lyzr (advisory agents) — see Section 8 for each agent

| Item | Decision |
|---|---|
| Endpoint | `POST https://agent-prod.studio.lyzr.ai/v3/inference/chat/` with header `x-api-key` (already used in `apps/api/lyzr.ts`) |
| Agents | Created in Lyzr Studio, one agent ID per role; **Structured Output ON** with the JSON schema in Section 8; Responsible AI policy attached |
| Gateway | Replace `LyzrFixtureModel` with `apps/api/ai/gateway.ts` (Section 8.1) |
| Data gate | P0 (EMULATOR, HOSTED_FIXTURE): fictional fixtures only. FIELD_DISCOVERY/AUTHORIZED_DESK: **off** unless `LIRA_AI_REAL_DATA_APPROVED=true` **and** a signed processor agreement reference **and** confirmed data residency are present in the approval file. Even then, only tokenised, redacted inputs (V16) |
| Session | New random `session_id` per call; `user_id = "lira-" + mode + "-" + hmac(caseId)`; no names, numbers or emails |
| Budget | Per-case and per-day caps (Firestore `aiBudgets` already exists); fail closed |
| Audit | Log agent key, model version noted in approval file, prompt SHA-256, response SHA-256, schema-valid yes/no, latency. Never log content in hosted modes |

### 7.5 Gemini

Keep the adapter **fixture-only** as today. Do not extend it. The PRD bans free tiers with real data. If you want one AI vendor, remove Gemini and keep Lyzr.

### 7.6 Transparency-log witnesses (R06)

| Witness | Mechanism |
|---|---|
| Public repository | Daily job commits the signed tree head JSON to a public GitHub repo (`lira-tree-heads`) via a GitHub App token in Secret Manager |
| Partner witness 1 | DLSA or university endpoint receives `POST` of the head and returns its own signature, or polls `/v1/public/verify-head` |
| Partner witness 2 | NGO or second institution, same protocol |
| Cross-check | Daily job compares all witness copies; mismatch ⇒ incident + alert (T60) |

### 7.7 Payments (B02 only)

| Item | Decision |
|---|---|
| Provider | **Razorpay** payment links / UPI (or any RBI-authorised aggregator) |
| Rule | Fixed fee up front, digital, receipted by SMS; waivers for women heirs opening a file, BPL, heir watch |
| Hard rule | No code path from payment state into outreach, alerts or readiness (V17). Enforce with an ESLint import restriction |
| Fake | `FakePayments` always returns PAID or WAIVED |

### 7.8 Official sources (Bhoomi, Kaveri, e-Pauti, CERSAI, RCCMS, Kutumba/e-Janma)

No public APIs are assumed. Keep `JurisdictionConnector` as a port. Until an MoU exists:
- Staff enter official notice dates, outcomes and charges as **official events** with a source pointer; a second staff member verifies (your existing event + verify flow). Watchman jobs create **manual check tasks** on a schedule.
- **Never scrape Bhoomi** without written permission.
- L12 (e-Pauti OTP gap) and L13 (Kutumba/e-Janma) stay disabled ports until a lawful route exists.

### 7.9 Post and eSign

- India Post: operator books Speed Post; API stores tracking number hash and delivery outcome entered by staff. Protected heirs: address only if heir-given (S03).
- eSign (R10): **not in this build** (PRD: P2 partial, P3 full). Leave a port stub.

---

## 8. Lyzr agents: exactly what to put in Lyzr

**Principle:** Lyzr agents *suggest*. Deterministic code decides workflow; humans decide anything consequential. No Lyzr agent ever sees a phone number, an address, a protected heir, an Aadhaar fragment, or a real name in P0. The Caller, Rules checker and Watchman from the PRD are **code, not Lyzr**.

Create these in Lyzr Studio:

### 8.0 Shared setup (all agents)

| Setting | Value |
|---|---|
| Responsible AI policy | `LIRA_Safety_Policy`: PII redaction ON, secrets masking ON, prompt-injection protection ON, toxicity ON; banned keyword list: "share is", "you will get", "agree to transfer", "give up your share", "valuation", "market value", "OTP", "Aadhaar number", "deadline is" |
| Structured Output | ON, with the schema for that agent (below). The server still validates (TypeBox) and rejects anything else |
| Knowledge base | `lira_public_law_kb` (Section 8.6), attached where listed |
| Temperature | Low (0–0.2) |
| Memory | Off (no cross-session memory) |
| Model | Choose in Studio; pin it; record the model name in the approval file. Test Kannada quality on fixtures before enabling Kannada-output agents |
| Common system rules (prepend to every agent) | "You are an assistant inside LIRA. You only suggest. You never decide who is an heir, never state any person's share, never exclude anyone, never call anything a valuation, never compute a legal deadline, never ask for or output phone numbers, addresses, Aadhaar or money. Inputs use tokens like H1, H2, P1. Output only JSON matching the schema. If you are unsure, return an empty list with reason UNSURE." |

### 8.1 Gateway (`apps/api/ai/gateway.ts`)

```text
callAgent(agentKey, payload):
  1. agentKey must be in the allowlist (doc_reader_assist, objector, referral_drafter, staff_explainer, script_checker)
  2. gate check (mode, approval file, V16)
  3. redact(payload): drop contact fields; replace names with tokens; strip 12-digit sequences;
     reject if protected persons present
  4. budget check (per case, per day); fail closed with 429
  5. POST v3 inference/chat; timeout 20 s; redirect: error; response size cap 32 KB (raise from 2 KB)
  6. parse response.response as JSON; validate with TypeBox schema; enums only from allowlists
  7. store as AiSuggestion { agentKey, inputSha, outputSha, valid, createdAt } — status SUGGESTED
  8. never apply automatically; a human accepts or rejects each suggestion (logged)
```

### 8.2 Agent 1 — `lira-doc-reader-assist` (Locate, L01–L02)

- **Purpose:** suggest field candidates from **already-redacted OCR text** when Tesseract output is messy (old handwritten Kannada, RTC tables).
- **Input:** `{ sourceKind, pageIndex, ocrLines: [{lineNo, text}], expectedFields: Field[] }`
- **Output schema:**
```json
{ "candidates": [ { "field": "PARCEL|EXTENT|HOLDER|VILLAGE|RELATIONSHIP|ENCUMBRANCE|BOUNDARY",
                    "original": "string <= 120", "lineNo": 0, "confidence": "LOW|MEDIUM" } ],
  "unreadable": [ { "lineNo": 0, "reason": "string <= 80" } ] }
```
- **Rules in prompt:** copy text exactly as written; never normalise survey suffixes (42/2A stays 42/2A); never guess unreadable digits; never output HIGH confidence.
- **Human check:** operator confirms each field (existing review flow).
- **Phase:** P0 fixtures. Real data only behind the AI gate.

### 8.3 Agent 2 — `lira-objector` (Locate/Record, PRD Objector)

- **Purpose:** test the file like a hostile Village Accountant or third party before submission. Its findings show to the reviewer **before** any summary (G03).
- **Input:** tokenised case projection: persons (token, relation label, claim label, alive state, sex if reported, branch, contact status, number provenance categories), parcels (land type, charges known), flags, sources list (kind + label), open questions unanswered, confirmation timestamps (relative).
- **Output schema:**
```json
{ "findings": [ { "code": "MISSING_DAUGHTER_BRANCH|PREDECEASED_BRANCH_UNASKED|WIDOW_UNLISTED|SINGLE_SOURCE_NUMBER|SAME_DAY_CONFIRMATIONS|GRANT_OR_TRUST_LAND|LINEAGE_GAP|DEATH_CLAIM_UNVERIFIED|GUARDIAN_CONFLICT|EXISTING_CHARGE|PERSONAL_LAW_REVIEW|DOCUMENT_MISSING|OTHER",
                  "persons": ["H1"], "explanation": "string <= 240", "kbRefs": ["string"] } ] }
```
- **Knowledge base:** attached (succession law texts, KLR Act s.128–129).
- **Rules in prompt:** list concerns only; never conclude the file is complete; cite KB chunk IDs for law points.
- **What code does with it:** each finding becomes a `Flag` with `raisedBy: OBJECTOR_AGENT`; closing needs two humans (V15). The deterministic rules always run too; the agent is a second opinion.

### 8.4 Agent 3 — `lira-referral-drafter` (Inform, I08, PRD Referral agent)

- **Purpose:** on the heir's request, draft (a) a short Kannada objection text (takraru) in the heir's own words for the RI/Tahsildar, and (b) a referral summary for DLSA.
- **Input:** `{ purpose: "OBJECTION_DRAFT" | "DLSA_SUMMARY", heirWords: "human-transcribed text", caseFacts: tokenised facts, officialNoticeDateText?: string }`
- **Output schema:**
```json
{ "draftKn": "string <= 1200", "draftEn": "string <= 1200",
  "missingInfo": ["string"], "disclaimer": "INFORMATION_NOT_LEGAL_ADVICE" }
```
- **Rules in prompt:** keep the heir's meaning; no legal conclusions; no shares; no deadlines beyond quoting the given notice date text; neutral tone; never negotiate.
- **Human check:** operator reads it back to the heir; heir approves; advocate/DLSA reviews before filing (G07).
- **Blocked when:** mediation requested with an unreached heir or a minor (V20) — code blocks before calling the agent.

### 8.5 Agent 4 — `lira-staff-explainer` (Inform, staff-facing only)

- **Purpose:** plain-language status summary for the operator and reviewer (why INCOMPLETE, what to do next). **Never sent to heirs**; heirs get reviewed templates only.
- **Input:** readiness result codes, flag codes, ladder states (counts only), open questions.
- **Output schema:**
```json
{ "summaryEn": "string <= 600", "summaryKn": "string <= 600",
  "nextActions": [ { "code": "VISIT_IN_PERSON|REQUEST_ALT_NUMBER|SEND_LETTER|ASK_OPEN_QUESTION|REFER_DLSA|REFER_ADVOCATE|WAIT_CALLBACK|REQUEST_VA_NOTICE", "persons": ["H2"] } ] }
```
- **Rule:** next actions must be from the enum; code ignores anything else.

### 8.6 Agent 5 — `lira-script-checker` (Inform, V4)

- **Purpose:** second check on new IVR/SMS templates before the human Kannada reviewer: banned intents, missing DPDP notice, wrong order, unclear wording, segment length.
- **Input:** `{ templateId, lang, text, intendedUse: "FIRST_CONTACT|HEADSUP|READBACK|RECEIPT|ALERT|OBJECTION_HELP" }`
- **Output schema:**
```json
{ "violations": [ { "code": "ASKS_CONSENT_TO_TRANSFER|ASKS_SHARE_CLAIM|ASKS_MONEY_OR_OTP|MISSING_DPDP_NOTICE|MISSING_OPT_OUT|NAMES_RELATIVE|COMPUTES_DEADLINE|TOO_LONG|UNCLEAR", "detail": "string <= 200" } ],
  "plainerKn": "string <= 400" }
```
- **Rule:** the deterministic `scriptLint.ts` is authoritative; this agent can only add warnings. Publishing still needs two humans.

### 8.7 Knowledge base `lira_public_law_kb`

Upload **only public, official texts** you already collect in `packs/south-india-corpus` plus:
- Hindu Succession Act 1956 (gazette text incl. Schedule) and Karnataka amendment text
- Karnataka Land Revenue Act 1964 ss.127–129 and s.56
- Legal Services Authorities Act s.12; NALSA/KSLSA FAQ
- Mediation Act 2023 (exclusions)
- Registration Act 1908 s.17
- RBI collateral-free agri loan circular
- DPDP Act 2023 and Rules 2025
- TRAI TCCCPR and the 2025 directions on consent and opt-out

Never upload case data, family trees or any personal data to the KB.

### 8.8 What is NOT in Lyzr (and why)

| PRD agent | Implementation | Reason |
|---|---|---|
| Rules checker | `succession.ts` (deterministic) | Must be reproducible and never decide heirs |
| Caller | Telephony port + ladder | Live calls must follow reviewed, frozen scripts |
| Watchman | Scheduled jobs + manual official events | Must quote official dates, never compute |
| Orchestrator | Existing deterministic planner (extend) | PRD: deterministic orchestrator orders every step |
| Lyzr Manager Agent / multi-agent orchestration | **Do not use** | Would move workflow decisions into an LLM |

---

## 9. Configuration

### 9.1 `.env.example` (new keys; values come from Secret Manager in hosted modes)

```bash
# Mode
LIRA_MODE=EMULATOR                 # EMULATOR | HOSTED_FIXTURE | FIELD_DISCOVERY | AUTHORIZED_DESK
LIRA_APPROVED_DESK_CONFIG=         # absolute path to reviewed approval JSON (FD and AUTHORIZED_DESK)

# GCP / Firebase
FIREBASE_PROJECT_ID=demo-lira
LIRA_APPROVED_PROJECT_ID=
LIRA_GCP_REGION=asia-south1
LIRA_KMS_LOG_SIGNING_KEY=          # projects/.../locations/asia-south1/keyRings/lira/cryptoKeys/log-signing
LIRA_KMS_CONTACT_DEK_KEY=          # .../cryptoKeys/contact-dek
LIRA_SECRET_LOOKUP_PEPPER=         # Secret Manager resource name
LIRA_TASKS_QUEUE=                  # projects/.../queues/lira-outreach
LIRA_CURSOR_SECRET=

# Telephony / SMS
LIRA_TELEPHONY_PROVIDER=FAKE       # FAKE | EXOTEL | PLIVO
LIRA_EXOTEL_ACCOUNT_SID=
LIRA_EXOTEL_API_KEY=               # secret
LIRA_EXOTEL_API_TOKEN=             # secret
LIRA_EXOTEL_SUBDOMAIN=api.in.exotel.com
LIRA_EXOTEL_CALLER_ID=             # published ExoPhone
LIRA_EXOTEL_FLOW_ID_FIRST_CONTACT=
LIRA_PLIVO_AUTH_ID=
LIRA_PLIVO_AUTH_TOKEN=             # secret
LIRA_DLT_ENTITY_ID=
LIRA_DLT_HEADER=
LIRA_DLT_TEMPLATE_IDS_JSON=        # {"FIRST_CONTACT_KN":"...","HEADSUP_KN":"...","RECEIPT_KN":"..."}
LIRA_WEBHOOK_PATH_TOKEN=           # secret path segment for webhooks
LIRA_PUSH_CALL_WINDOW=10:00-19:00  # IST, verify against TRAI rules
LIRA_PRECONSENT_MAX_SMS=1
LIRA_PRECONSENT_MAX_CALLS=2

# Voice
LIRA_VOICE_PROVIDER=FAKE           # FAKE | SARVAM
LIRA_SARVAM_API_KEY=               # secret
LIRA_SARVAM_TTS_MODEL=bulbul:v3

# Lyzr
LIRA_LYZR_ENABLED=false
LIRA_LYZR_API_KEY=                 # secret
LIRA_LYZR_AGENTS_JSON=             # {"doc_reader_assist":"<24hex>","objector":"...","referral_drafter":"...","staff_explainer":"...","script_checker":"..."}
LIRA_LYZR_MAX_CALLS_PER_CASE=10
LIRA_LYZR_MAX_CALLS_PER_DAY=200
LIRA_AI_REAL_DATA_APPROVED=false   # only true with DPA + residency in approval file

# Gemini (fixture only)
ENABLE_GEMINI_FIXTURES=false

# Payments
LIRA_PAYMENTS_PROVIDER=FAKE        # FAKE | RAZORPAY
LIRA_RAZORPAY_KEY_ID=
LIRA_RAZORPAY_KEY_SECRET=          # secret
LIRA_RAZORPAY_WEBHOOK_SECRET=      # secret
LIRA_DESK_FEE_PAISE=19900          # fixed; never per heir

# Witnesses
LIRA_WITNESS_GITHUB_REPO=          # owner/lira-tree-heads
LIRA_WITNESS_GITHUB_APP_KEY=       # secret
LIRA_WITNESS_ENDPOINTS_JSON=       # [{"name":"DLSA","url":"https://...","publicKey":"..."}]
```

### 9.2 Approval file (extend your existing `DeskApproval`)

Add fields the config loader must check before enabling each live adapter:
`dltEntityId`, `dltTemplatesReviewedBy`, `cpaasContractRef`, `processorAgreements: { cloud, cpaas, voice, ai?, payments? }`, `aiDataResidencyConfirmed`, `tahsildarInstructionRef` (G06), `dlsaTieUpRef`, `advocatePanelRef` (G07), `witnesses: [≥2]`, `neutralPayerRef` (B01), `safetyProtocolVersion`, `dpdpNoticeVersion`, `grievanceNumber`, `retentionScheduleVersion`.

### 9.3 Gates (startup fails if a live adapter is on without its gate)

| Adapter | Allowed modes | Gate fields required |
|---|---|---|
| Firestore real project | FD, AUTHORIZED_DESK, HOSTED_FIXTURE | region = asia-south1, Blaze, audit logs on (checked at deploy) |
| Telephony/SMS live | AUTHORIZED_DESK (FD only with explicit `fdTelephonyApproved`) | dltEntityId, cpaasContractRef, processorAgreements.cpaas, dpdpNoticeVersion, grievanceNumber |
| Voice live | HOSTED_FIXTURE (static prompts), FD, AUTHORIZED_DESK | processorAgreements.voice for any per-case synthesis |
| Lyzr | EMULATOR, HOSTED_FIXTURE (fixtures); FD/AUTHORIZED_DESK only if `LIRA_AI_REAL_DATA_APPROVED` | processorAgreements.ai, aiDataResidencyConfirmed |
| Payments live | AUTHORIZED_DESK | processorAgreements.payments, neutralPayerRef present (B01 launch rule) |
| Witness posting | all hosted | ≥ 2 witnesses configured |

CI keeps blocking every live adapter (as today).

---

## 10. Security and DPDP checklist (implement, then test)

- [ ] Aadhaar regex (12 digits, Verhoeff check) masks text to last 4; image redaction draws opaque boxes over matched OCR word boxes with `sharp`; operator can mark thumbprint regions to blur before save (L01, T61). Be honest in the UI: automatic thumbprint detection is not implemented.
- [ ] Contact vault separate from land data; AES-256-GCM with KMS-wrapped DEKs; numbers masked to operators after entry (S11, T74).
- [ ] Number blocklist: applicant, operator, centre numbers (L11, T44).
- [ ] One new case per heir number per 30 days without central review (S17, T65).
- [ ] Protected mode projection + audit of every view of a protected record (S03, T50).
- [ ] DNC list as salted HMAC; refusal deletes the number (I12, T64).
- [ ] DPDP first-contact notice text versioned and lint-checked (T62).
- [ ] DSR endpoints: access, correction, erasure within 90 days; erasure deletes content, keeps salted leaf (R13).
- [ ] Retention jobs: notice evidence until mutation certified + 3 years; logs ≥ 1 year; 48-hour notice before deletion (R13). Extend your existing retention runner.
- [ ] Breach runbook: notify affected people without delay and the Data Protection Board.
- [ ] Rate limits on read-back by code: per number, per day; wrong code returns nothing (R07, T59).
- [ ] Webhook signature checks + secret path token; replay protection with idempotency keys.
- [ ] MFA for privileged roles; no bulk export endpoint.
- [ ] Anomaly alert: many cases against one number; one operator with high not-reached rate (S13).

---

## 11. Tests

### 11.1 Keep and rewrite

Keep T01–T37. Rewrite any that assert removed behaviour: day-7 "file proceeds as normal", press-1 alone = confirmed, six pushed calls in five days, pay on delivery, the words valuation/valuer, family-tree certificate as reviewed fact.

### 11.2 Add (map to files)

| Tests | File | Needs |
|---|---|---|
| T38–T45, T52–T54, T69–T73, T80 | `tests/unit.test.ts` (domain) | Pure functions |
| T46, T62 | `tests/unit.test.ts` (scriptLint) | Template fixtures |
| T47–T51, T55–T57, T63–T66, T75–T79, T82 | `tests/integration.test.ts` | `apps/mock-phone` + emulator |
| T58–T60 | `tests/integration.test.ts` (translog) | Fake KMS signer, two fake witnesses |
| T61 | `tests/unit.test.ts` (redact) | Fixture image with fake Aadhaar |
| T67–T68 | `tests/integration.test.ts` (watchman) | Manual official events |
| T74, T81 | `tests/api.test.ts` | Role projections; config gates |
| End-to-end story | `tests/e2e.test.ts` | Extend demo: Pune daughter heard, sister protected, brother disputes, objector flags missing branch, INCOMPLETE then COMPLETE, same-moment alert, outcome diff |

### 11.3 New benchmarks (fictional)

- `benchmark-heirs.ts`: 30 family fixtures (predeceased son/daughter branches, widows, second marriage, Muslim family, minor with applicant guardian, married-out daughter) → contact list recall must be 100% for listed relatives; zero shares output.
- `benchmark-outreach.ts`: persona matrix in mock-phone → V9 never exceeded; no "informed" without readback.

---

## 12. Milestones (build in this order)

| # | Milestone | Main files | Done when |
|---|---|---|---|
| M1 | People + family graph + rules checker | `model.ts`, `schema.ts`, `domain/succession.ts`, `openQuestions.ts`, `siblingCompare.ts`, `deathClaim.ts`, routes 6.1 (family, persons, rules) | T40–T42, T52 pass; heir benchmark green |
| M2 | Contact vault, provenance, protected mode, DNC | `contactVault`, `numberProvenance.ts`, `protected.ts`, KMS/pepper fakes | T43, T44, T50, T51, T64, T65, T74 pass |
| M3 | Outreach engine + telephony/SMS ports + `apps/mock-phone` | `outreach.ts`, `ports.ts`, `adapters/telephony/{fake,exotel}.ts`, Cloud Tasks fake, webhooks | T47, T48, T55, T56, T63, T76 pass |
| M4 | Statements, against-interest, consent, transparency log, receipts, read-back | `statements.ts`, `identity.ts`, `translog.ts`, log routes, daily head job, witness fakes | T43, T45, T49, T57–T60 pass |
| M5 | Readiness gate, packets COMPLETE/INCOMPLETE, submit-to-VA, two-person rules, freeze | `readiness.ts`, `effects.ts`, packet templates | T38, T39, T41, T53, T77, T79, T80 pass |
| M6 | Alert layer: watchers, stage/name/charge, outcome diff, same-day date, protected suppression | `alerts.ts`, watch routes, scheduler fake | T66–T68 pass |
| M7 | Price range rename + borrow/sell changes | `priceRange.ts`, `borrow.ts`, `sellChecks.ts`, pack fields | T69–T73 pass; old routes 410 |
| M8 | Lyzr gateway + 5 agents (fixtures) + KB list | `apps/api/ai/gateway.ts`, schemas, fixture prompts | Agents return schema-valid JSON on fixtures; gate tests (T81) pass; no PII leaves in any test |
| M9 | Payments (B02) + operator ledger (B05) | `payments.ts`, `ledger.ts`, Razorpay fake | T75 passes; lint rule blocks payment imports into outreach |
| M10 | Cloud profile: Blaze, asia-south1, KMS, Secret Manager, Cloud Run, Tasks, Scheduler, audit logs | `config.ts`, deploy scripts, runbook | Staging deploy with fixtures; startup refuses missing gates |
| M11 | DPDP + security checklist (Section 10), DSR, retention, grievance | ops routes | Checklist ticked; runbook updated |
| M12 | Demo and docs | `desk-cli/story.ts`, `docs/` | 6-minute fictional demo per PRD 13.4 runs with `npm run demo:all` |

---

## 13. What code cannot do (paperwork gates, owner = team)

- DLT entity, header and template registration; CPaaS contract; published caller number.
- Processor agreements with Google Cloud, CPaaS, voice, AI (Lyzr) and payments; confirm Lyzr data residency and deployment option in writing.
- Written Tahsildar/DC instruction (G06); DLSA tie-up; advocate panel (G07).
- Two independent log witnesses (DLSA, university or NGO) besides the public repo.
- A committed neutral payer before any live outreach (B01 launch rule).
- Kannada reviewer sign-off on every script and prompt audio; safety protocol and staff training.
- Field answers that change code: FD-1 (how the 15-day notice is served), FD-2 (does e-Pauti need every heir's OTP), FD-4 (pick-up test and provider choice), FD-12 (Bhoomi watch permission).

## 14. Open questions that affect code

1. Exact TRAI call-hour window and consent rules for LIRA's call category (sets `LIRA_PUSH_CALL_WINDOW` and V9).
2. Whether Exotel flows can play per-case dynamic prompts and return DTMF to our webhook at each step, or whether Plivo is needed.
3. Lyzr: data residency, retention of prompts/responses, and whether structured output is enforced at generation or only validated.
4. Whether Tahsildars accept LIRA's evidence pack in s.129 inquiries (affects R11 priority).
5. Whether any official API or MoU for Bhoomi status exists (would replace manual official events).
