# Upgrade status (12 December 2026)

Spec: `UPGRADES.md`. Checks on this code: typecheck, lint and build clean; 76 unit/API + 4 end-to-end + 9 integration + 1 rules tests pass (90).

## Built
- Engines: A.GG.AA and survey reconciliation, price and loan readiness (five reference parcels reproduced), buyout and family-deed duties, legal gates and mediation block, record-against-declaration differences, SHA-256 seal chain and section 63(4) annex, UPI links and operator pay.
- Calls: notice before questions, press 8 to withdraw, silent `*` duress key, read-back on call-back, missed-call webhook, desk keypad simulator, jobs kept in the database with a cron tick.
- Screens: Land & price (with the parcel on the 3D land), Scan records (masking in the browser), Fees, Dossiers (four printable packs with QR), more agents, public Watch and Verify pages.
- Six new agents with server-checked answers and a cache, nine knowledge base files, SuperFlow webhooks, red-team, Sarvam audio and sample-parcel scripts.

## Built differently from the spec, on purpose
| Spec | What LiRA does | Why |
|---|---|---|
| Outreach needs a paid retainer | Off unless `LIRA_REQUIRE_RETAINER=true` | An applicant could block co-heirs by not paying; breaks the v1 rule that payment never gates outreach |
| SuperFlow approval submits the file | The decision is recorded; a signed-in reviewer still confirms | A shared webhook secret must not stand in for a second person |
| Kaveri rate table for 8 taluks | Staff type the rate and say where they read it | No verified gazette figures were available; invented rates would be false records |
| OCR text to the AI | Only the values staff confirm, as tokens | Names cannot be reliably removed from Kannada OCR text |
| `/api/...` paths, `backend/src/engines` | `/v1/...`, `packages/domain/v2` | The repository's existing layout |
| Firebase Hosting + Render | Render serves both | One origin; nothing to configure twice |

## Not built
- Sarvam Document AI (only Gemini reading is wired).
- Recording a spoken answer and Sarvam speech-to-text (a reviewer types the transcript).
- TRAI DLT template IDs and categories (SMS is still simulated).
- Six-month watchlist check-in; postal receipt upload; guardian consent step on the call.
- SuperFlow approval API call from LiRA; the flow itself must be drawn in Lyzr Studio.

## Not tried
Any live call, Gemini reading, the six new Lyzr agents, SuperFlow, the red-team run, a real phone, light mode on the new screens.

## Know this
- After `*`, the operator sees that heir as protected. Someone watching closely could guess why.
- The watchlist does not prove the subscriber owns the number. A match only says a file was opened, and holds it.
- A watchlist match happens when staff save the survey identity on the Land & price tab.
- Legal statements and Kannada, Tamil, Telugu and Marathi wording are unreviewed.
