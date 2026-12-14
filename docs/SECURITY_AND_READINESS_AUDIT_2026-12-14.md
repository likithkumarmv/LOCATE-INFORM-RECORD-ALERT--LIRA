# LiRA security and readiness audit — 14 December 2026

Scope: current local checkout, synthetic data, Firebase emulators, the built frontend, and the configured public URL. This is an engineering review, not a production penetration test or an approval to process real land records. No deployment or live call was made during this audit.

## Working status

| Check | Result | Evidence / limit |
| --- | --- | --- |
| Frontend to backend | Pass locally | `scripts/verify-case-browser.ts` completed authenticated case, scenario, evidence and draft flows. `frontend/src/api.ts` sends same-origin `/v1` requests through the desk, with Bearer token and mutation preconditions. |
| Frontend text | Pass for core scope | Kannada and English UI text says LiRA prepares a private case file, not an official title, consent, bank decision or certified valuation. Practice and uncertain call/SMS states are labeled. No claim of field validation is supported by this audit. |
| Backend unit/API tests | Pass | 199/199 on 14 December. |
| Firestore rules | Pass | Direct anonymous and signed-in client access denied in emulator. |
| Firebase integration | Pass | 9/9 with Auth and Firestore emulators. |
| End-to-end emulator journeys | Pass | 7/7, including OCR, packet/receipt recovery and 30-case read envelope. |
| Browser rendering | Pass for checked flows | Mobile landing renders, is keyboard focusable, reloads offline with no page errors; authenticated synthetic case workflow also passed. Automated screen reader and every UI branch were not covered. |
| Public call webhook URL | **Fail** | Configured `LIRA_PUBLIC_URL` answered `/v1/health/live` with HTTP 404 and HTML, not LiRA JSON. Twilio cannot complete its callback to this address. `npm run check:public-webhook` reproduces the failure without placing a call. |

## Requested security controls

| Control | Status | Finding |
| --- | --- | --- |
| Row-level authorization on every API route | Pass for staff routes | The API's shared route wrapper verifies Firebase ID tokens. Org/case services check active membership, role and assignment; 162 OpenAPI operations require `StaffToken`. The other 30 are explicitly public/special operations, so per-row authorization is not applicable to each. Internal callbacks have separate credentials. |
| Never trust frontend | Pass | API validates body, query, path, content type, role, case scope, idempotency key and `If-Match`. Frontend role hiding is only a usability layer. |
| Rate limiting | Partial | Staff and public routes have limits; login, reset, puzzle and public forms have additional limits. Desk counters are process-local. Hosted per-IP identity trusts forwarded headers unless the proxy strips client-supplied values. Global caps reduce bypass, but multi-instance production needs a shared limiter and trusted-proxy configuration. |
| Sanitize user input | Pass with limits | TypeBox schemas bound accepted shape/length; text redaction and React escaping cover key paths. This is not a guarantee against every future rendering sink. |
| Parameterized queries | Pass | Firestore uses structured document operations. Optional Neo4j queries pass values separately as `parameters`. |
| Locked-down CORS | Pass locally | Explicit origin allowlist, narrow methods/headers and same-origin desk check. Deployment must set exact `LIRA_ORIGIN_ALLOWLIST` and `LIRA_HOST_ALLOWLIST`; permissive wildcard was not found. |
| HTTPS everywhere | **Pending deployment** | Hosted mode has HSTS and redirects requests identified as HTTP by `x-forwarded-proto`; it depends on a TLS-terminating proxy. The current public URL does not reach LiRA. Backend-to-provider graph traffic uses HTTPS. |
| IDOR | Pass in tested cases | Assignment and scope tests reject strangers, unassigned staff and cross-org access; guest links are scoped and short-lived. Cannot establish absence of all IDORs without a full external penetration test. |
| Stopping abuse / graceful stop | Partial | Opt-out, holds, process shutdown and queue retry exist. Process-local throttles and the unsigned synthetic voice trial exception need production review. |
| Debug mode off in production | Pass in blueprint | `render.hackathon.yaml` now sets `NODE_ENV=production`; no exposed debug API found. Live host environment still needs verification after deployment. |
| CAPTCHA on public forms | Partial | Anonymous write forms use a time-limited, single-use proof-of-work puzzle and rate caps. It is not a managed bot challenge such as Turnstile; determined bots can solve it. |
| Log admin actions | Pass for tested flows | Staff creation requires active ADMIN and writes `STAFF_ADDED` audit event. Shared API logs nonpublic route, method, status and latency without raw body. Actual hosted log retention/access is not verified. |
| Private storage buckets | Not applicable locally / unverified in cloud | App does not use Cloud Storage buckets for case evidence. Firestore client rules deny direct access. Any Firebase project's default bucket ACL must be checked separately before real-data use. |
| Hide admin pages | Pass | Admin navigation is role-filtered; direct client routes no longer render unauthorized pages; `/desk/staff` checks active ADMIN server-side. |
| Vulnerable packages | Partial | `npm audit --omit=dev` finds 0 backend and 0 frontend production vulnerabilities. Backend full audit has 13 moderate findings in development tooling, mainly `firebase-tools` transitive packages. Do not describe the full dependency tree as clean. |
| File upload types | Pass for current flow | Multipart size/count limits; byte-signature sniffing for PDF/image; PDF scripts, encryption, attachments and excess pages rejected. Hosted raw uploads disabled. |
| Security review | Done for listed controls | Source/route review plus local adversarial and emulator tests. External security testing and real infrastructure controls remain unverified. |
| Security headers | Pass locally | Desk sends CSP, HSTS in hosted mode, X-Frame-Options, nosniff, referrer and cross-origin policies. API now sends no-store, CSP, X-Frame-Options, nosniff and HSTS for hosted/real modes. |
| Webhook signatures | Partial | Twilio voice, gather, status, SMS and inbound callbacks verify `X-Twilio-Signature`; Razorpay uses HMAC and internal callbacks use secrets. A narrow unsigned voice/gather exception exists for enrolled, expiring synthetic trial calls in `HOSTED_FIXTURE`. Disable/remove that exception before real-data operation. |

## Changes made during this audit

- Apply host validation and hosted HTTP redirect before payment, Twilio callback and audio routes.
- Add global caps for payment and public requests, alongside per-IP caps.
- Do not bind the LAN payment listener in hosted mode.
- Require active call-capable staff on `/desk/calls` and `/desk/calls/sync` even when the phone provider is unavailable.
- Block unauthorized case page rendering before client redirect.
- Add API response security headers.
- Update dev dependencies and lockfile; high-severity audit finding removed. Thirteen moderate dev findings remain.
- Add `npm run check:public-webhook`; accept either desk `ok` or API `UP` liveness JSON.
- Set production `NODE_ENV` in the hosting blueprint.

## Before a live call can complete

1. Deploy the desk process to a reachable HTTPS host and point `LIRA_PUBLIC_URL` at that exact host. The present tunnel returns HTML 404.
2. Set the exact host and origin allowlists. Run `npm run check:public-webhook`; it must return `reachable:true` and JSON.
3. Confirm that `/desk/twilio/voice`, `/desk/twilio/gather` and `/desk/twilio/status` are reachable by Twilio and that provider signatures pass. A successful outbound REST request alone does not prove callback reachability.
4. Rotate the Twilio auth token previously shared in chat, update the private environment, and use only verified recipient numbers for test calls.

Do not use this local pass as proof that real-world data processing, payment, land title or a production deployment is ready.

Twilio reference: [HTTP retrieval failure](https://www.twilio.com/docs/api/errors/11200) and [secure webhooks](https://www.twilio.com/docs/usage/webhooks/webhooks-security).
