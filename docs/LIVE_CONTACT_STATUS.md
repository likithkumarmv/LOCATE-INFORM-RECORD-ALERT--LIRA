# Live demo contact status

Verified 13 December 2026 using the sole privately configured demo recipient. No private credentials or full recipient numbers are recorded here.

The active Twilio account is a trial. A custom SMS connectivity message was rejected with provider code 572006, which requires predefined trial templates. A subsequent request using the user's original `sms_appointment_reminders` template was accepted. A separate read of the message log confirmed `delivered` with no provider error.

One call using Twilio's predefined keyboard-input sample was accepted and observed ringing. A later provider read reported `no-answer` and zero seconds duration. No additional call was attempted. This sample does not create a LiRA heir statement, identity check or consent record.

## Callback service

The temporary HTTPS tunnel is `https://groom-ninth-prize.ngrok-free.dev`. It forwards to the fixture-only local desk on loopback port 4311. The `/v1/health/live` endpoint was observed returning `ok` in `HOSTED_FIXTURE` mode. The tunnel and local server must remain running. This is not permanent deployment at `lirabharat.xyz`.

The `/api/health` routing issue was fixed and the live endpoint also returned `ok` after restart. Eighteen desk/automation tests passed, as did backend type checking and lint.

Private `.env` settings contain this callback URL and ingress hostname. No sender or credential values are printed by the diagnostic scripts. The local allowlist contains only the user's verified phone. The server starts without creating staff or sending password emails.

```powershell
$env:LIRA_DESK_WEB_PORT='4311'
npx tsx --env-file=.env scripts/start-live-demo.ts
ngrok http 4311
```

If the tunnel hostname changes, update `LIRA_PUBLIC_URL`, the host allowlist and origin allowlist in `.env`, then restart the desk. Do not start a second tunnel on the same endpoint while one is already active.

## Automation and trial limits

Hosted live-provider mode automatically processes due queued actions and synchronizes call outcomes while awake. The workflow still requires staff initiation, actual recipient responses and designated reviewers. Calling windows, contact caps, opt-outs and uncertain-send reconciliation remain in place.

LiRA's configured SMS adapter currently sends reviewed account-owned Content Templates. This trial did not authorize the Content Templates API. The successful appointment-reminder sample establishes connectivity only. It must not be silently substituted for a land notice, read-back receipt or identity message. Full LiRA wording requires appropriate provider account capabilities and approved message configuration.

Twilio documents shared trial senders and predefined SMS content in its [trial restrictions](https://www.twilio.com/docs/usage/trials). Voice trial behavior is described in [Try out Voice](https://www.twilio.com/docs/usage/trials/try-out-voice). No account upgrade, paid number purchase or billing change was made.

## Repeatable diagnostics

`node --env-file=.env scripts/diagnose-live-contact.mjs` reads provider capabilities without sending. `scripts/check-live-sms.mjs` checks recent delivery to the single allowed recipient. The `test-live-sms.mjs --send --trial-template` and `test-live-call.mjs --send` commands each make a live request and consume trial units. Do not run them repeatedly during debugging. Raw provider identifiers and secrets are excluded from printed results.
