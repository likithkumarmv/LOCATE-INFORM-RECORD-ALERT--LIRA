# LiRA staff app: run and demo

Everything here is free and runs on your own computer. No account, no card, no real keys.

## Run

Needs Node 24 and Java (for the Firebase emulator). The app's source is in `frontend`. From the repository root:

```powershell
npm run desk:web
```

This installs and builds the app, then starts everything with an empty case list. Open <http://127.0.0.1:4310>. The page starts in Kannada; the button at the top switches to English. Data is erased when you stop it (Ctrl+C).

**Signing in locally.** Each role has a local account: `demo-operator@lira.invalid`, and the same with `reviewer`, `central`, `safety`, `admin` and `partner`. Their shared local password is `fixture-local-password-only` in [fixtures/seed.ts](../fixtures/seed.ts). These accounts exist only in the local emulator. Each "**Role**:" step below means: sign in as that account.

To change the screens with live reload, keep the command above running and run `npm run dev` in `frontend` (<http://127.0.0.1:5173>).

## Repeatable command-line walkthrough

Run `npm run demo:heirs` from the repository root. The walkthrough creates a fictional family in memory, uses simulated calls and messages, and prints each result. It checks that an unreached heir keeps the file incomplete, two people record the not-reached status, record extents disagree, and valuation abstains when there are no comparable sales. The script checks its results and exits with an error if an assertion fails. It uses no live provider or real family data.

For the visual walkthrough below, start the staff app in advance and rehearse the role changes. The local case list resets when the app stops.

## Staff app walkthrough

Use only made-up numbers. The last digit decides what the fake phone does: 3 no answer, 4 says someone is missing, 5 disputes, any other confirms.

1. **Operator**: New case, tick consent, create. Add person so there are three. Set H1 male, H2 female, H3 male. Save family.
2. Answer the succession questions: religion Hindu, self-acquired, no partition, no will. Save. Press "Work out who must be contacted".
3. **Heirs & contacts**: under "Phone numbers" for H1, H2, H3 add `9845000001`, `9845000002`, `9845000003`. Only the last two digits are shown afterwards.
4. **Outreach**: Start outreach, then **Call heirs now**. Without Bolna the call simulator answers: H1 and H2 confirm, H3 does not. With Twilio ([TWILIO.md](TWILIO.md)) or Bolna ([BOLNA_AGENT.md](BOLNA_AGENT.md)) your verified phone rings and the answers appear when the call ends.
5. **Heirs & contacts**: open "⋯ H3", Propose NOT REACHED. **Overview**: create the fee. Sign out.
6. **Central reviewer**: the Review queue shows it. Open the case, "⋯ H3", Confirm NOT REACHED. Sign out.
7. **Operator**: open the case, **Submit**, Propose submission. Sign out.
8. **Admin**: the case ID and version are filled in; press Assign, then Sign the transparency log. Sign out.
9. **Reviewer**: open the case, **Submit**, Confirm and submit. Download the VA file (PDF).

The file is submitted as **INCOMPLETE**, on purpose: one heir was not reached and questions are open. Say this out loud: LiRA never calls a file complete when an heir has not been heard.

Also worth showing: "Public pages" (no sign-in), the Reach report (central reviewer), and "Stop a file" (DLSA partner; needs the case ID and version).

## What to say honestly

- SMS, payments and the government office are **simulated**. Voice calls are real only when Bolna is set up, and only to verified numbers; otherwise they are simulated too.
- It is not a title certificate or legal notice.
- The Kannada wording has not been checked by a native reader.
- `npm run desk:web` runs locally with fixed stand-ins for the AI agents. A hosted copy exists only after you follow [DEPLOY.md](DEPLOY.md).

## Not built

Against the frontend requirements: photo/PDF upload with redaction preview, showing a full number (reveal), offline tablet capture, heir names (the API uses H1, H2 tokens), the applicant ID check, random call-backs, the integrity dashboard beyond the reach report, staff account management, policy packs and retention screens, and A4 print layouts apart from the VA PDF.

## Checks

```powershell
npm run typecheck
```

```powershell
npm run lint
```

```powershell
npm test
```
