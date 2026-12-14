# Put LiRA online (free tiers, fictional data only)

One Render web service runs the pages and the API. Data and sign-in are in your own Firebase project, suggestions come from your Lyzr agents, and calls to your verified phones go through Twilio ([TWILIO.md](TWILIO.md)) or Bolna ([BOLNA_AGENT.md](BOLNA_AGENT.md)). SMS stays simulated unless Twilio SMS is explicitly enabled with approved templates as described in [TWILIO.md](TWILIO.md); payments remain simulated.

**Never paste a key into a chat or a committed file.** Keys go in `backend/.env` (ignored by git) on your laptop, and in the Render dashboard online.

## 1. Firebase (free Spark plan, no card)

1. [console.firebase.google.com](https://console.firebase.google.com): **Create a project**. Google Analytics off.
2. **Authentication** → Get started → **Email/Password** → Enable.
3. **Firestore Database** → Create database → location **asia-south1 (Mumbai)** → production mode.
4. Project settings → General: note the **Project ID** and **Web API key**.
5. Project settings → Service accounts → **Generate new private key**. Keep the file outside this folder.
6. Upload the rules (deny all browser access) and indexes, from the `backend` folder:

```powershell
npx firebase login
```

```powershell
npx firebase deploy --only firestore --project YOUR_PROJECT_ID
```

Cloud Storage is not used: it needs a paid (card) plan, and the demo stores no document files.

## 2. Lyzr

1. Create the agents in [LYZR_AGENTS.md](LYZR_AGENTS.md) and note each agent ID.
2. Copy your API key from your Lyzr account settings.

## 3. Try it on your laptop

Create `backend/.env` with:

```text
LIRA_MODE=HOSTED_FIXTURE
GOOGLE_APPLICATION_CREDENTIALS=C:/path/outside/the/repo/firebase-key.json
FIREBASE_PROJECT_ID=your-project-id
LIRA_APPROVED_PROJECT_ID=your-project-id
LIRA_FIREBASE_WEB_API_KEY=your-web-api-key
LIRA_ADMIN_EMAIL=you@example.com
LIRA_CURSOR_SECRET=any-random-text-of-40-characters-or-more
LIRA_HOST_ALLOWLIST=127.0.0.1:4310
LIRA_ORIGIN_ALLOWLIST=https://127.0.0.1:4310
LIRA_AI_SYNTHETIC_LIVE=true
LIRA_LYZR_API_KEY=your-lyzr-key
LIRA_LYZR_AGENT_OBJECTOR=24-character-id
LIRA_LYZR_AGENT_STAFF_EXPLAINER=24-character-id
LIRA_LYZR_AGENT_SCRIPT_CHECKER=24-character-id
# Twilio or Bolna calls: see TWILIO.md (Twilio works only on the online link)
LIRA_BOLNA_API_KEY=your-bolna-key
LIRA_BOLNA_AGENT_ID=your-bolna-agent-id
LIRA_BOLNA_ALLOWED_NUMBERS=9XXXXXXXXX,8XXXXXXXXX
```

```powershell
npm run desk:cloud
```

Open http://127.0.0.1:4310. The first start writes the policy packs, creates one admin account for `LIRA_ADMIN_EMAIL` and emails that address a password link. Open the link (check spam), choose a password, then sign in. The case list starts empty.

**Adding staff.** Sign in as the admin, open **Admin → Staff accounts**, enter an email and a role. The person gets the same kind of link. You need one **Operator** and a different person as **Reviewer** before a file can be submitted, then assign both to the case on the same page. Gmail "plus" addresses (`you+reviewer@gmail.com`) let you try every role with one inbox.

## 4. Online (Render free web service)

1. Push this repository to GitHub.
2. [render.com](https://render.com): sign in with GitHub → **New** → **Blueprint** → pick the repository. `render.yaml` describes the service.
3. Enter the values it asks for (same as above). For the host and origin use your Render address, for example `lira-desk.onrender.com` and `https://lira-desk.onrender.com`.
4. In the service's **Environment** page add a **Secret File** named `firebase-key.json` with the contents of your key file, then redeploy.

A free service sleeps when idle and takes about a minute to wake: open the link before you present. Use the same `LIRA_CURSOR_SECRET` for the laptop and online, or contact numbers saved by one cannot be read by the other.

## Tonight: what Render will also ask for

Copy these from `backend/.env` on your laptop: `LIRA_LYZR_AGENT_CASE_PLANNER` and the other agent IDs, `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `NEO4J_DATABASE`, and `LIRA_SARVAM_API_KEY`. Leave `LIRA_UPI_VPA` empty, or the test QR becomes a real payment link. Add `LIRA_OCR_GEMINI_KEY` if you have the key.

The code on your laptop must be committed and pushed first. After the first deploy, open the link and try: a sample case, "Let the agent work", the bank link, and the test payment.

## What the public link allows

Anyone with the link sees the sign-in screen and the public pages. Only people an admin has added can open a desk; there are no shared accounts. Judges need their own account: add their email on the Admin page. Lyzr calls are capped by `LIRA_AI_MAX_CALLS_PER_DAY` (100 in `render.yaml`). Real applicants need the legal approvals the API enforces; do not enter real data.

## Due calls need a timer

A sleeping free server places no calls on its own. After deploying, set a free timer (for example cron-job.org) to send, every 10 minutes:

`POST https://<your-address>/v1/internal/cron/tick` with the header `x-cron-secret: <the value of LIRA_CRON_SECRET>`

This also keeps the server awake. Online with a real phone line the clock is the real one, so calls wait for calling hours.
