# Publish LiRA at lirabharat.xyz

Checked against provider documentation on 13 December 2026. No hosting account or DNS changes have been made by this setup work.

## Free demonstration hosting

Use a Render Free Node web service for the existing frontend and API, with Firebase Authentication and Firestore in a separate project for fictional data. Keep usage within each provider's current free quotas. The domain registration and renewal are separate costs.

Render Free supports custom domains and managed HTTPS. It sleeps after 15 minutes without inbound traffic and can take about one minute to wake. Its local filesystem is ephemeral. Store persistent records in Firestore. The local OCR benchmark and local PDF tools are not installed by the basic Node deployment. Present the existing benchmark results and backup recording rather than promising hosted local OCR.

Sources are [Render Free](https://render.com/docs/free), [custom domains](https://render.com/docs/custom-domains) and [DNS configuration](https://render.com/docs/configure-other-dns).

## Deploy the existing repository

1. Use a Firebase project for synthetic data. Enable email/password sign-in and Firestore. Follow the Firebase details in [DEPLOY.md](DEPLOY.md), including deploying the default-deny rules and indexes.
2. Create a Render Node web service from the GitHub repository and select its Free plan. This repository's Git root already contains `package.json`. If your uploaded repository nests it, set the root directory to that folder.
3. Build with `npm ci --include=dev && npm --prefix frontend ci --include=dev && npm --prefix frontend run build` and start with `npx tsx apps/desk-web/server.ts`. The explicit dev install is required because the build and start command use TypeScript tooling while `NODE_ENV=production`. Alternatively, create a Blueprint with the custom path `render.hackathon.yaml`. Render supports [custom Blueprint paths](https://render.com/docs/infrastructure-as-code).
4. Use the settings below. Upload your Firebase service-account JSON as a Render secret file named `firebase-key.json`. Keep it out of Git.
5. First verify the `onrender.com` address. The first admin receives a password-reset email and adds an operator and independent reviewer through the app. Hosted mode has no shared practice passwords.
6. Add `lirabharat.xyz` in the service's Custom Domains settings. Render also adds the corresponding `www` domain. Follow the DNS instructions it displays.
7. Add your custom hosts and origins to the environment and redeploy. Open the domain and check sign-in, case creation, scenario comparison and evidence baseline saving with fictional data.

```text
LIRA_MODE=HOSTED_FIXTURE
FIREBASE_PROJECT_ID=your-project-id
LIRA_APPROVED_PROJECT_ID=your-project-id
GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/firebase-key.json
LIRA_FIREBASE_WEB_API_KEY=your-firebase-web-api-key
LIRA_ADMIN_EMAIL=your-admin-email
LIRA_CURSOR_SECRET=a-private-random-secret-with-at-least-32-bytes
LIRA_HOST_ALLOWLIST=your-service.onrender.com,lirabharat.xyz,www.lirabharat.xyz
LIRA_ORIGIN_ALLOWLIST=https://your-service.onrender.com,https://lirabharat.xyz,https://www.lirabharat.xyz
LIRA_PUBLIC_URL=https://lirabharat.xyz
ENABLE_RAW_UPLOADS=false
LIRA_AI_SYNTHETIC_LIVE=false
```

First deploy without Twilio, Bolna or payment settings. After the domain passes `npm run check:public-webhook`, add the rotated Twilio credentials and the verified-number allowlist privately as described in [TWILIO.md](TWILIO.md). Lyzr is optional: add its key and reviewed agent IDs privately only if you choose to enable synthetic live AI. The detailed Lyzr settings remain in [DEPLOY.md](DEPLOY.md) and `.env.example`.

## DNS choices

| Host | Record | Target |
|---|---|---|
| `@` | ALIAS/ANAME or provider-supported flattening | Your actual `your-service.onrender.com` hostname |
| `www` | CNAME | Your actual `your-service.onrender.com` hostname |

If your registrar does not support apex flattening, Render currently documents an apex A record of `216.24.57.1`. Recheck the service's displayed DNS instructions before entering it. Cloudflare has provider-specific CNAME instructions. Preserve existing email MX and unrelated TXT records. Review conflicting records for these web hosts, including AAAA entries, before changing them. Then click Verify in Render and wait for HTTPS provisioning.

## Can Lyzr credits host LiRA?

[Lyzr Architect deployment](https://docs.lyzr.ai/enterprise/architect/build/deployment) documents managed app hosting and custom domains for Architect apps. This does not establish that Agent Studio credits can run an arbitrary existing Fastify/Firebase backend or pay Render charges. Check the product and entitlements in your own account. LiRA already uses Lyzr through server-side APIs, so changing its hosting is independent of agent credits.

For this repository, the documented Render path is the direct deployment route. An Architect migration would require checking GitHub import, server runtime support, environment secrets and Firebase connectivity. No credit-to-hosting conversion has been verified.

Free Render services sleep after idle time, so a cold Twilio callback can fail or time out. Open the site before a judged call; for reliable scheduled calling use an always-on service or a supported external scheduler. Do not claim unattended calls are reliable on a sleeping free instance.

## Presentation fallback

Open the hosted address several minutes before judging. Keep the local rehearsal and the captioned WebM available. Hosting configuration is prepared here, but the domain is not deployed or verified by these files. Account access and your registrar's DNS settings are still needed to make it live.
