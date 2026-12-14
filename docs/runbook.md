# LiRA operations and data policy

For an outreach SMS whose provider acceptance is unknown, the desk shows an uncertain delivery after two minutes. A central reviewer checks the provider records and records delivered, undelivered or not sent. LiRA does not automatically resend the message, because the provider may already have accepted it. For heads-up messages, the next ladder step waits for a provider receipt or reviewer reconciliation. An application restart or lost provider response may leave this check pending.

## Runtime profiles

| Profile | Case authority | Inputs |
| --- | --- | --- |
| EMULATOR | Loopback Firebase Auth and Firestore with project `demo-lira` | Synthetic case data and local test documents |
| HOSTED_FIXTURE | Named Spark project with ADC and approved HTTPS ingress | Server-owned fixture evidence and bounded case selectors |
| AUTHORIZED_DESK | Approved local desk, Firebase project, org and current policy pack | Purpose-limited metadata and transient originals processed on loopback |
| LAB | Independent Python process | Fixed fictional queues with four to twelve variables |

The API verifies the Firebase ID token audience, verified staff email and revocation. It then checks seat, role and case assignment in the tenant. The Admin SDK bypasses direct client Rules, so applications use the API, and direct Firestore access is denied. Create real staff and receiver accounts out of band. A Firebase web configuration key identifies the client configuration. It does not authorize access. [Firebase token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

For a hosted fixture environment use a separate approved Spark project, least-privilege ADC, explicit ingress host and HTTPS origin allowlists, a 32-byte or longer cursor secret and verified database location. Check actual costs and usage in the project. [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)

The authorized desk requires an absolute path in `LIRA_APPROVED_DESK_CONFIG`. The reviewed file contains `projectId`, `orgId`, `packDiscriminator` as the permitted pack version prefix, a written `reference`, `reviewedBy`, `validUntil`, `retainWorkingDays`, `retainAuditDays`, `localCustodyApproved`, `documentEgressBlocked` and `publicHelp`. Use an independently reviewed and dated primary and alternate walk-in contact in both languages. The `publicHelp` shape is the one in `packs/karnataka.ts` with real approved values and `synthetic: false`. Keep the config outside the checkout with restricted filesystem permissions.

## Document and print custody

Intake checks media signatures, encrypted and active PDF features, pages, size and decoded image dimensions. The worker receives bytes over a local pipe, uses a randomized temporary directory and runs Poppler and offline Kannada and English Tesseract with fixed binaries and deadlines. An approved field may enter Firestore with its exact source text, typed value and pointer. Originals and full OCR stay at the desk. Record a manual checked field if the input is unusable.

For a real desk, configure the OS to block network access for the document and printing workers, and limit temporary files and printing paths to the approved desk account. The host config attests to these controls. Deploying a firewall or ACL remains part of the named host review. Use trusted Poppler, Tesseract and Chromium builds. Stopped workers leave only transient files on the desk. Startup removes abandoned directories it owns.

Print only the authorized audience projection. The API rechecks assignment, revision, pack and kill switches before returning a rendered PDF. Take paper copies directly from the printer. Use the same dated, generic independent help contact from the case packet or the public route. LiRA does not record public help activity.

## Availability and operating limits

Use the static `offline-help` command and local source inspection during authority outages. Firebase availability governs case writes and effects. On an uncertain submission, read the action status, then retry with the same request key and payload when needed. The exact approval ID names the one queue effect and deterministic sandbox receipt. Verified source updates are separately reviewed and cite the supplied source.

Control raw uploads, advisory release, estimate numbers, sandbox and optional model calls independently. For policy changes, stage a new immutable pack and have a different permitted seat publish it. To reinstate an earlier policy, stage its reviewed content under a new version and obtain fresh approval. Existing approvals remain pinned to their original scope.

The optional hosted Gemini adapter requires an explicitly confirmed free-tier fixture project, restricted secret and pinned model. It sends a server-owned synthetic snippet and never processes a desk original. Use the deterministic fallback on timeout or quota. [Gemini terms](https://aistudio.google.com/docs/terms)

## Closure, retention and restore

Review holds and authority before changing access. Closing blocks new case work and release. Withdrawal immediately removes assignment visibility. Fixture retention windows are 30 days from closure for working data and 90 days for minimized audit. An authorized desk reads its approved windows from the host configuration.

For case retention, call `POST /v1/orgs/{orgId}/retention/runs` in `DRY_RUN` mode, review the result and execute with its plan ID. The server checks the closed version and hold, quarantines the case, and removes known working collections in resumable batches. A minimal tombstone prevents ordinary restoration. Use a separate audit retention run for minimized audit metadata. Handle external copies under the host's physical custody policy.

For the restore rehearsal, use `POST /v1/orgs/{orgId}/cases/{caseId}/retention/backup` to export an encrypted capsule of a closed case's goal, locale and locality. Move the capsule to approved local custody. Restore it to the same existing closed record with `/retention/restore` and a current If-Match. This preserves closure and does not reactivate withdrawn cases, approvals or assignment. Real installations require a separate `LIRA_BACKUP_SECRET` with at least 32 bytes.

## Public India rollout

Start with public discovery and expand reviewed services area by area. The read-only API includes all 36 states and union territories. The directory sources are the [government contact directory](https://igod.gov.in/sg/states), [state registration websites](https://ngdrs.gov.in/NGDRS_Website/state_ut_links.php), [DILRMP report on online records](https://dilrmp.gov.in/dilrmpold/physcial/report/pdf/stateror), state portal publications and [NALSA legal aid](https://nalsa.gov.in/legal-aid/). Use official Local Government Directory identifiers when adding districts, subdistricts and villages. [Local Government Directory](https://data.gov.in/catalog/local-government-directory-lgd)

| Service | Release requirements |
| --- | --- |
| Public guidance | No-account access to official sources, a dated local coverage label, safe fallback, low-bandwidth design, readable local-language steps and an assisted path. |
| Resident accounts | Optional signup for saved work, verified contact, recovery, session revocation, and access to a resident's own drafts and messages. Sharing or delegation requires an explicit case grant and an expiry. |
| Assisted case processing | Named host and local reviewers, invite-only staff with strong authentication, least-privilege assignments and a reviewed policy pack for the specific area and land class. Use the current desk-local original document pipeline for the initial pilot. |
| Case review and release | Source pointers, case revision and role-checked approvals. Record decisions separately from official results. Test correction, withdrawal, appeal or grievance routing and session revocation. |
| Notices and data | Purpose-specific intake and disclosure, private notification preferences, minimal event text, retention and erasure workflows, incident response and a backup and recovery exercise. Obtain review of applicable obligations and commencement dates. |
| Valuation and real integrations | Independently approved transaction data and held-out local validation, partner consent and scoped access, explicit consequences and acknowledgement handling. Release each connector separately. |

A pack identifies the state, district/subdistrict applicability, urban or rural and land class, supported journey, official terms, required records, office routes, documented fees, local language, source dates and independent sign-off. Customary or restricted tenure and unusual records need approved specialist paths. Expired or unavailable packs fall back to the directory and verified contact routes. DoLR explains that record stewardship stays with the State or Union Territory. [DILRMP](https://dilrmp.gov.in/)

For a public launch, decide with the operator which data the service needs, who can access it, where it is processed, how consent and deletion work, who handles grievances and what is needed for security and incident response. The final DPDP rules have phased commencement. [MeitY's notified DPDP Rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf#page=24)

Keep judging data in its own synthetic environment. Appoint a pilot operator that can authorize staff, handle documents and accept accountability for the trial. Plan voice and read-back quality checks, impaired-connectivity rehearsal, on-device performance, and measurements of task completion and source-citation accuracy. Tech4Bharat explicitly permits disclosed simulated integrations and expects vernacular, voice-first, assisted workflows. [Tech4Bharat FAQ](https://thegavshackathon.com/faq) · [Problem statements and evaluation](https://thegavshackathon.com/docs/Tech4Bharat-2026-Problem-Statements.pdf#page=3)

## Judging run and optional Lyzr

The 13 December submission should show one complete inheritance case. Introduce the nationwide directory, import the fictional RTC, expose the disagreement with mutation, then show the agent's reason for replanning. Read back the Kannada checklist and show the approved A4 packet. Close with the sale and borrowing outputs and the explicit sandbox receipt. Replay the recorded reference after shutdown to demonstrate recovery. Keep the printed packets and a local recording as presentation backups. Dated source notices and borrowing range use fictional sources throughout the judging demo.

For an optional Lyzr comparison, create a dedicated Agent Studio agent in the approved workspace with a simple model, one iteration and no external tools, uploaded knowledge or persistent conversation memory. Use an instruction such as “Assess these fictional parcel and extent examples. Return only a JSON object with a suggestion of REVIEW_SOURCE or RECHECK_PACK.” Confirm credit eligibility and usage in the workspace before enabling the optional path. The adapter uses fixed fixture fields and a synthetic session identity. Model output can suggest a review step. The case policy and human approval govern effects. [Lyzr Chat With Agent](https://docs.lyzr.ai/enterprise/api/agents/chat) · [Lyzr rate limits](https://docs.lyzr.ai/enterprise/agent-studio/governance/rate-limits)

Run `npm run demo:seed` to create the local seed state and start Auth and Firestore as shown in the README. Copy `.env.example` to the ignored `.env`. Set `ENABLE_LYZR_FIXTURES=true`, `LIRA_LYZR_CREDITS_APPROVED=true`, `LIRA_LYZR_AGENT_ID`, `LIRA_LYZR_API_KEY`, and `LIRA_LYZR_MAX_CALLS=1` for the first test. The request cap resets on API restart, so pair it with a workspace limit. Start the API with `npm run dev` and use the fixture-only command below.

```text
npm run desk -- --demo plan synthetic-04 mutation-conflict-v1
```

A run that gets a valid Lyzr answer shows `providerEngine: LYZR` and `provider: AVAILABLE`. Verify the status and actual usage in the Lyzr workspace. On timeout, quota or malformed output the LiRA review plan remains available. The normal automated demo forces Lyzr off.

## Quantum experiment

Run `npm run lab` for ten CPU references. For Aer, install its pinned requirements in a separate Python virtual environment and call `python experiments/quantum/lab.py --provider aer --out artifacts/lab/aer.json`. QpiAI and IBM use separate pinned SDK requirements. The QpiAI path checks the named backend's credit rate. IBM requires the named Open Plan CRN and positive quota evidence. Both default to disabled and return a typed skip when access or metering cannot be established. The experiment has no case effects. [QpiAI SDK](https://docs.qcloud.qpiai.tech/) · [IBM Quantum plans](https://quantum.cloud.ibm.com/docs/en/ibm-quantum-platform/plans-overview)


## Hosted deploy (v2, M10)

Nothing here has run against a real project yet. The first staging deploy is the test.

1. **Project.** New Blaze project, Firestore in `asia-south1` (cannot change later), Cloud Run, Cloud Tasks, KMS and Secret Manager in the same region. Turn on Data Access audit logs for Firestore, KMS and Secret Manager.
2. **Keys.** KMS key `log-signing` (asymmetric EC P-256 SHA-256) and `contact-dek` (symmetric). Run `wrapNewDek` once (`apps/api/adapters/gcp.ts`) and store the output as secret `LIRA_CONTACT_DEK_WRAPPED`. Store the pepper as `LIRA_SECRET_LOOKUP_PEPPER`.
3. **Install clients.** `npm install @google-cloud/kms @google-cloud/tasks` (loaded by name; startup says so if missing).
4. **Queue and scheduler.** Cloud Tasks queue `lira-outreach`. Cloud Scheduler `POST {service}/v1/internal/jobs/tree-head` at 23:55 IST, body `{"org":"<org>"}`, header `x-lira-webhook-token`.
5. **Approval file.** Reviewed JSON with the fields in spec 9.2; `LIRA_APPROVED_DESK_CONFIG` points at it.
6. **Start.** `LIRA_MODE=FIELD_DISCOVERY` or `AUTHORIZED_DESK`. Startup refuses stand-in keys, signer or queue, any non-`asia-south1` resource, and any live provider whose paperwork or secrets are missing.
7. **Live telephony and voice adapters are not built.** They need the provider sandbox and DLT templates; selecting them fails startup on purpose.

## Deleting a file with heirs on it (R13)

1. The file must be closed, past the working retention window and not on legal hold.
2. If it has statements or contact attempts, the official mutation outcome must have been entered at least three years ago.
3. `POST /retention/runs` with `DRY_RUN` also tells every listed heir (`RETENTION_NOTICE_KN`, or a letter where SMS is not allowed). Post the queued letters that day.
4. `EXECUTE` with that plan works from 48 hours to 7 days later.
5. Kept afterwards: log leaves (salted hashes), the do-not-contact list, payments and ledger, grievances and data-rights requests.

## Suspicious patterns (S13)

A central reviewer, safety lead or admin checks `GET /ops/anomalies` weekly: a number on three or more files, or an operator with five or more listed heirs of whom half or more were not reached. A hit is a reason to look, not proof of wrongdoing. Nothing is pushed to anyone.

## Personal data breach

Have a lawyer confirm the deadlines before launch. Fill the contacts in before real data is used.

| Role | Name and phone |
|---|---|
| Incident lead |  |
| Deputy |  |
| Legal adviser |  |
| Grievance contact published to heirs |  |

1. **Contain (first hour).** Revoke the affected staff accounts (`PATCH` the member to inactive), rotate the exposed secret, and set `LIRA_TELEPHONY_PROVIDER=FAKE` if calls or SMS are involved.
2. **Preserve.** Export Cloud Audit Logs and the app audit for the window. Delete nothing; put affected files on legal hold.
3. **Assess.** Which files and heirs, what data, since when. Protected heirs (safety lead) come first.
4. **Report to CERT-In within 6 hours** of noticing a reportable cyber incident (CERT-In Directions, 2022).
5. **Tell the Data Protection Board without delay**, then send the detailed report within 72 hours (DPDP Rules, 2025).
6. **Tell each affected person without delay**, in Kannada: what happened, what it means for them, what we did, what they can do, whom to call. Contact protected heirs only through central staff, never by SMS.
7. **Afterwards.** Write down the cause and the fix, and record the incident with the files it touched.
