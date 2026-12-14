# LiRA hackathon release evidence

Prepared 13 December 2026 for a synthetic demonstration without outreach.

## Rehearsed result

The actual staff frontend and in-process API completed a scripted case with three reported heirs, inconsistent extents, a charge, a hypothetical missing heir, an evidence baseline, a subsequent filing change, review alerts and practice-draft restoration. Test authentication and MemoryStore are used for this reproducible browser recording. No production account or live service was invoked.

The final video is `artifacts/hackathon/lira-demo.webm`, 29.64 seconds, 1440 by 900, captioned without narration. A browser played through all 741 video frames to the end. Its compact duration makes it a backup overview. Use the two-minute pitch and the three-minute live screen sequence from [HACKATHON.md](HACKATHON.md) for judging.

## Verification evidence

| Check | Result |
|---|---|
| Full main suite | 179 passed, zero failures |
| Firestore rules | One passed, zero failures |
| Backend type check and lint | Passed |
| Frontend production build | Passed, existing large-bundle warnings remain |
| Authenticated browser rehearsal | Passed with zero page errors |
| Landing page keyboard focus and mobile rendering | Passed smoke check |
| Static shell reload while offline | Passed |
| Practice draft save and restore | Passed |
| Backup video playback | Passed |
| Hosted configuration shape | Passed for fixture mode and the domain allowlist |
| Earlier unchanged backend integration and end-to-end suites | Nine integration and seven end-to-end tests passed during the preceding implementation work |

Full current test output is in `artifacts/hackathon/full-tests.log`. Rules output is in `rules-tests.log`. Browser assertions and workload measurements are in `rehearsal.json`. Video metadata is in `video-check.json`. Warm local read latency varies with machine load and is not a production capacity claim.

## Deliverables

- Updated repository README and reproducible `npm run demo:hackathon` command.
- Pitch, judge questions, screen sequence and submission checklist.
- Setup and recovery guide.
- Domain hosting guide and minimal fixture-only Render Blueprint.
- Captioned backup video, screenshot and machine-readable rehearsal result.
- Selected presentation files and SHA-256 checksums in `artifacts/hackathon/LiRA-Hackathon-Submission.zip`.

The ZIP contains presentation assets, not the full source tree. The GitHub repository remains the code submission. Generated videos and recordings are ignored by Git and must be attached to the event portal separately.

## Practical limits

This is a rehearsed hackathon prototype. Live hosting and DNS have not been activated or verified. No event-specific rubric, video format requirement or deadline has been supplied. The current recording is WebM with captions and no narration. General GIS workflows, empirically calibrated valuation, independently reviewed legal coverage, full accessibility certification and production monitoring remain outside the demonstrated scope. The 400-image synthetic OCR benchmark reported failed recognition for damaged examples and does not prove real-record accuracy.

Existing bundle-size warnings can affect first-load speed. Preload the demo before presenting and keep the local video available. No claim of government affiliation, title certification or nationwide novelty is made.
