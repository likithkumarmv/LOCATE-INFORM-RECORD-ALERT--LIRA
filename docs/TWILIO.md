# Real calls with Twilio

LiRA rings an heir's phone, asks the questions in Kannada and then English, and records the **keys they press**. Nothing is guessed from speech. An heir counts as heard only after pressing 1 on the read-back of their own answers.

## What the free trial allows

- Calls only to numbers you have verified (**Console → Phone Numbers → Verified Caller IDs**), up to 5.
- Twilio plays its own trial message first and asks the person to press a key. Tell them beforehand.
- The call comes from a US number, so it shows as international.
- Trial minutes are limited. SMS is not sent by this app.

## Settings

Twilio must be able to reach the app, so calls work on the **online** link (Render), not on `127.0.0.1`.

| Variable | Value |
|---|---|
| `LIRA_TWILIO_ACCOUNT_SID` | Console home page, starts with `AC` |
| `LIRA_TWILIO_AUTH_TOKEN` | Console home page. A secret: only in Render or `backend/.env` |
| `LIRA_TWILIO_FROM` | Your Twilio number, like `+1XXXXXXXXXX` |
| `LIRA_TWILIO_ALLOWED_NUMBERS` | Your verified Indian mobiles, comma separated |
| `LIRA_PUBLIC_URL` | The online address, like `https://lira-desk.onrender.com` |

The app calls nobody outside the allowed list. When Twilio and Bolna are both set, Twilio is used.

## Quick test call

Put the SID, token and From number in `backend/.env`, then ring your own verified phone:

```powershell
node --env-file=.env scripts/test-call.mjs 9XXXXXXXXX
```

## Try it

1. Make a case, add an heir whose phone number is on the allowed list, work out the contact list, then **Start outreach**.
2. Press **Call heirs now**. The phone rings straight away at any hour: this pilot moves its own clock into the 10:00 to 19:00 calling window. Call only people who expect it.
3. Answer, get past Twilio's message, then press 1, your answers, 1 to confirm, and 1 or 2 for consent.
4. The screen updates a few seconds after you hang up.

If no call arrives, read the service log for `Twilio refused a call (error …)` and look that number up in Twilio's error list. In the Console, also check **Voice → Geo permissions** allows India.
