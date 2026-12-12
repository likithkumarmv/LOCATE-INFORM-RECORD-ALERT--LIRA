# LiRA v2 build status (M1–M12)

All milestones are built against fakes. No live provider has run and no real key exists in the repo.
Run `npm run demo:heirs` for the in-memory heir-centric walkthrough; `npm run demo:all` runs it, then the v1 emulator story.

## Section 10 checklist

| Item | State |
|---|---|
| Aadhaar masking (Verhoeff) in stored text; opaque image boxes | Done (`packages/evidence/redact.ts`, T61). Text fields and reviewed facts are masked at save. Automatic thumbprint detection is **not** built; callers pass boxes. |
| Contact vault, AES-GCM, masked hints | Done (M2). KMS-wrapped data key adapter built, **not run against a real project**. |
| Number blocklist, one case per number per 30 days | Done (M2, T44, T65) |
| Protected projection and audited views | Done (M2, T50) |
| DNC as salted HMAC | Done (M2, T64) |
| First-contact notice lint | Done (script lint, T62) |
| DSR access, correction, erasure (90-day clock) | Done (M11). Erasure removes stored numbers and keeps the log leaf. |
| Retention for notice evidence (until mutation certified + 3 years), 48-hour deletion notice, logs at least a year with real data | Done. "Certified" means the Bhoomi outcome was entered; a file without one is kept. |
| Breach runbook | Written (`docs/runbook.md`). Contacts are blank and a lawyer must confirm the deadlines. |
| Read-back rate limit | Done (M4, T59) |
| Webhook signature, path token, replay protection | Done (payments, telephony) |
| MFA for privileged roles | **Not enforced in code.** It is a Firebase Auth project setting. |
| No bulk export endpoint | Done: none exists |
| Anomaly alerts (many cases per number, high not-reached rate per operator) | Done as a report to check (`GET /ops/anomalies`); nothing is pushed. |

## Known shortcuts

- Cloud KMS, Cloud Tasks, Razorpay adapters compile and are unit-tested against fakes of the client; first staging deploy is their real test.
- Exotel, Plivo and Sarvam adapters are **not built**; choosing them fails startup on purpose.
- `LIRA_DESK_FEE_PAISE` defaults to a placeholder.
- AI redaction also blanks date-like digit runs. The AI route spends budget again when a request is replayed.
- The Razorpay webhook handles `payment_link.paid` only, and no SMS receipt is sent for the fee.
- Price gate only applies when persons exist on the case.
