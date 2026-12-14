# Real calls with Twilio

LiRA rings an heir's phone, asks the questions (in Kannada and then English, or in the heir's own language with Sarvam), and records the **keys they press**. Nothing is guessed from speech. An heir counts as heard only after pressing 1 on the read-back of their own answers.

## What the free trial allows

- Calls only to numbers you have verified (**Console → Phone Numbers → Verified Caller IDs**), up to 5.
- Twilio plays its own trial message first and asks the person to press a key. Tell them beforehand.
- The call comes from a US number, so it shows as international.
- Trial minutes are limited. Live SMS is off until you enable SMS and configure the message templates you intend to use.
- For India delivery, confirm your Twilio account, sender and message templates are approved for the applicable DLT/carrier rules before enabling SMS.

## Settings

Twilio must be able to reach the app, so calls work on the **online** link (Render), not on `127.0.0.1`.

| Variable | Value |
|---|---|
| `LIRA_TWILIO_ACCOUNT_SID` | Console home page, starts with `AC` |
| `LIRA_TWILIO_AUTH_TOKEN` | Console home page. A secret: only in Render or `backend/.env` |
| `LIRA_TWILIO_FROM` | Your Twilio number, like `+1XXXXXXXXXX` |
| `LIRA_TWILIO_ALLOWED_NUMBERS` | Your verified Indian mobiles, comma separated |
| `LIRA_PUBLIC_URL` | The online address, like `https://lira-desk.onrender.com` |
| `LIRA_TWILIO_SMS_APPROVED` | Set to `true` only after the sender and templates are approved for your use |
| `LIRA_TWILIO_SMS_TEMPLATES_JSON` | LiRA template IDs mapped to account-owned Twilio `HX...` Content Template SIDs |

The app calls nobody outside the allowed list. When Twilio and Bolna are both set, Twilio is used.

SMS uses Twilio's `ContentSid`/`ContentVariables` API. Configure the templates needed for your demo using the account-owned content SIDs. Map placeholder positions to LiRA variable names (for example `"variables":{"1":"village"}`). `.env.example` shows the available LiRA template names. Only listed recipients can receive messages. Missing templates are unavailable and never count as successfully delivered. Twilio's signed status callback updates delivery state. A timeout remains uncertain and requires reviewer reconciliation before any resend. The SMS path is enabled only in the fixture/demo profile. Protected people are never texted by the outreach workflow.

## Automatic processing

With a configured real provider in hosted fixture mode, the desk processes due queued work when its listener starts and every 30 seconds while awake. It also synchronizes provider call outcomes. A staff member still starts the case's outreach workflow, and heirs answer for themselves. Calling windows, contact caps, protected status and opt-outs remain enforced. Unknown provider acceptance does not trigger an automatic resend.

A sleeping free host cannot execute its timer. The existing secret-authenticated `POST /v1/internal/cron/tick` endpoint can wake the service and process due work when invoked by an external scheduler. No external scheduler has been configured by this change.

Run `node --env-file-if-exists=.env scripts/contact-readiness.mjs` for a non-secret configuration report. This checks presence only and does not send a call or SMS. Keep verified numbers in the private `.env` allowlist. Use your verified phone for one demo participant and never interpret one phone's answers as independent confirmation from multiple heirs.

Twilio trial SMS accepts predefined `Body=` template names such as `sms_account_alerts`; custom LiRA text is unavailable during the trial. The trial WhatsApp sender similarly accepts only its predefined Content Template SIDs. Its Appointment Reminders template proves connectivity but must not be used as a land-case notice. LiRA's official alert flow therefore stays on Letter until a suitable LiRA-specific sender and template are approved and configured. See [Twilio trial SMS](https://www.twilio.com/docs/usage/trials/try-out-sms) and [WhatsApp Sandbox](https://www.twilio.com/docs/whatsapp/sandbox).

## Quick test call

Put the SID, token and From number in `backend/.env`, then ring your own verified phone:

```powershell
node --env-file=.env scripts/test-call.mjs 9XXXXXXXXX
```

## The heir's own language (Sarvam, optional)

Set `LIRA_SARVAM_API_KEY` (from [dashboard.sarvam.ai](https://dashboard.sarvam.ai)). Each family member's **language** on the Family tab then decides the voice: Kannada, English, Tamil, Telugu or Marathi. Other languages, or any Sarvam failure, fall back to Kannada then English. Only the fixed script is sent to Sarvam; no names, numbers or case details. The first call in a language takes a few seconds longer while the voice is prepared.

The Tamil, Telugu and Marathi wording has not been checked by a native speaker. Have it checked before real use (`apps/api/adapters/telephony/callScript.ts`).

## Try it

1. Make a case, add an heir whose phone number is on the allowed list, work out the contact list, then **Start outreach**.
2. Press **Call heirs now**. The phone rings straight away at any hour: this pilot moves its own clock into the 10:00 to 19:00 calling window. Call only people who expect it.
3. Answer, get past Twilio's message, then press 1, your answers, 1 to confirm, and 1 or 2 for consent.
4. The screen updates a few seconds after you hang up.

If no call arrives, read the service log for `Twilio refused a call (error …)` and look that number up in Twilio's error list. In the Console, also check **Voice → Geo permissions** allows India.
