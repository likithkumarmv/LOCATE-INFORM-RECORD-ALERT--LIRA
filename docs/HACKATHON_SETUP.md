# Reproduce the synthetic hackathon demo

Run commands from the repository root containing `package.json`.

## Requirements

Use Node.js 24.19.0 and npm. Install Chrome, Edge or Playwright Chromium for browser rehearsal. Video recording uses Playwright's bundled FFmpeg. Internet is needed for the initial dependency and browser downloads.

```powershell
npm ci
npm --prefix frontend ci
npx playwright-core install chromium ffmpeg
npm --prefix frontend run build
npm run demo:hackathon
```

The recorder starts a loopback server on an available port, constructs a fictional case in MemoryStore and exercises the real API and built frontend. It closes the browser and server when finished. It does not read `.env` or enable paid providers. There is no persistent demo login because the server is temporary.

Outputs are `artifacts/hackathon/lira-demo.webm`, `case-twin.png` and `rehearsal.json`. The WebM has captions and no narration. Play it in a modern browser, VLC or a player supporting WebM. If the hackathon portal requires MP4, convert with an installed full FFmpeg build and recheck playback. The bundled Playwright encoder is not a general conversion utility.

## Interactive local desk

Install Java 21 or newer for the Firebase emulator. Keep one emulator suite running at a time.

```powershell
npm run desk:web
```

Open `http://127.0.0.1:4310`. Use `demo-operator@lira.invalid` with `fixture-local-password-only` for local practice. Switch to English if preferred. Create a fictional case, add a reported family, then enter the synthetic extents and charge from [HACKATHON.md](HACKATHON.md). The existing `demo:web:seed` command rehearses an additional notification story and is not needed for this presentation.

## Verification commands

```powershell
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run test:e2e
node scripts/verify-browser.mjs
npm run demo:hackathon
```

Run integration and end-to-end commands sequentially because both need the emulator ports. PDF/OCR end-to-end checks also need local Poppler and Tesseract as described in the README. The 400-image benchmark additionally requires English and Kannada models under `artifacts/ocr-models` and runs with `npm run benchmark:ocr-400`. A Gemini key is not required for these local OCR checks.

## Recovery

If a browser rehearsal fails, read its first assertion and rebuild the frontend before retrying. If no browser is found, run the Playwright installation command above. If video encoding is unavailable, install Playwright FFmpeg. If emulator ports are occupied, stop the existing LiRA emulator process before starting another. Do not terminate an unidentified process.

The local MemoryStore rehearsal resets on every run. Save videos outside the temporary browser recording directory before sharing. The named `lira-demo.webm` is copied after the browser context closes.
