# Real calls with Bolna

A Bolna agent rings an heir's **verified** phone, asks the same questions as the keypad script, and LiRA reads the result back into the case. A Bolna trial account can call verified numbers only.

## Set up

1. In Bolna, verify each phone you will call (**Get a call from agent** → SMS code). Use only phones whose owners agree.
2. Create an agent. Language: Kannada (add English if you like). Paste the prompt below.
3. In the agent's **Extractions** tab add the five fields below, each answering only `yes`, `no`, `dispute` or `unclear`.
4. Put the API key, the agent ID and the verified numbers in `backend/.env` (or Render), never in chat or git:

```text
LIRA_BOLNA_API_KEY=
LIRA_BOLNA_AGENT_ID=
LIRA_BOLNA_ALLOWED_NUMBERS=9XXXXXXXXX,8XXXXXXXXX
```

## Agent prompt

```text
You are calling on behalf of LiRA, a free land-records help desk. Speak Kannada unless the person prefers English. Be calm and brief.
1. Say who you are, that this is a recorded information call, and that they may stop at any time. Ask if it is safe and convenient to talk now. If not, thank them and end the call.
2. Say that a family land record is being prepared and every family member should know about it.
3. Ask: "Is there any family member who should be included and may have been left out?"
4. Ask: "Is there anything about the family details that you believe is wrong or that you dispute?"
5. Repeat both answers back and ask: "Did I understand you correctly?"
6. Ask: "May we keep this record and send you updates?"
7. Thank them. Say free legal aid is available from the District Legal Services Authority.
Never ask for money, an OTP, Aadhaar or bank details. Never name other family members. Never mention shares or value, never give a deadline, and never ask anyone to agree to a transfer.
```

## Extraction fields

| Name | Question for the extraction |
|---|---|
| `safe_to_talk` | Did the person say it was safe and convenient to talk? |
| `anyone_missing` | Did the person say someone may have been left out? (`dispute` if they dispute the list) |
| `anyone_wrong` | Did the person say something is wrong or disputed? |
| `confirmed` | Did the person agree that the read-back was correct? |
| `consent` | Did the person allow the record to be kept and updates sent? |

LiRA marks an heir as heard only when `confirmed` is `yes`. Spoken answers then wait for a reviewer on the **Statements** tab.

## Limits

- SMS is not sent: it needs DLT registration.
- Numbers that are not on your list are never called; the attempt is recorded as failed.
- Calling families at large needs a purchased Indian number with company KYC.
