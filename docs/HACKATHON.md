# LiRA judge guide

## One sentence

LiRA connects land evidence to the decisions that depend on it, so families can understand discrepancies and see which earlier results need review when a record changes.

## Two-minute pitch

A family preparing an inheritance, sale or loan enquiry may have several records that disagree. One document shows two acres, another shows one acre and thirty guntas. A family member may be missing from the reported list. An old packet can still look convincing after its supporting evidence changes.

LiRA organizes that preparation through four actions. Locate brings together the parcel, reported family and document differences. Inform explains issues and lets staff compare hypothetical changes. Record preserves evidence snapshots and reviewed artifacts. Alert identifies previous results affected by new evidence.

Our demo uses a fictional Karnataka case with three reported heirs, conflicting extents and an outstanding charge. We simulate a possible missing heir and show the additional review required. Then we record a baseline and change a filing fact. LiRA identifies the earlier plan, packet and simulation that need review. Issued packets and approval use are separately protected by evidence fingerprints, so resetting the screen's baseline cannot make an old artifact current.

The core workflow runs locally without a paid model. Optional Lyzr agents help explain findings within fixed server rules. We tested 400 generated OCR images, including Kannada and degraded images. The damaged examples exposed a clear accuracy gap. We report that limitation openly.

LiRA supports preparation and review. Authoritative government checks, professional legal review and representative real-world evaluation remain necessary before production use. Our distinctive demonstration is the connection between evidence and its consequences across the whole case.

## Three-minute screen sequence

| Time | Action | Judge should observe |
|---|---|---|
| 0:00–0:30 | Open Land & price | Synthetic label, three reported heirs, RTC two acres and Akarband 1.75 acres |
| 0:30–1:00 | Select loan and simulate a missing heir | Extra review step while other restrictions remain |
| 1:00–1:30 | Record evidence baseline | Historical snapshot with evidence fingerprints |
| 1:30–2:15 | Record one filing change and reload | Earlier plan, packet and simulation flagged for review |
| 2:15–2:40 | Save and restore a practice draft | Tab-local recovery without submitting the draft |
| 2:40–3:00 | Explain scope and show test evidence | Synthetic preparation prototype with explicit gaps |

`npm run demo:hackathon` performs and records this sequence automatically. The recording includes captions and no narration. Its browser session uses a test authentication adapter against the real in-process API. Interactive emulator mode uses Firebase Auth instead.

## Questions to expect

**How does this differ from viewing a land record?** LiRA connects multiple evidence inputs, explains discrepancies and checks whether earlier artifacts still match their evidence.

**Does a checksum prove authenticity?** A checksum detects byte changes. Issuer authenticity requires separate signature or authoritative-source verification.

**Can it approve ownership or a loan?** No. It prepares an enquiry and flags uncertainty for the relevant professional or authority.

**What exactly is the digital twin?** A structured model of the case's recorded evidence. Historical ownership reconstruction and surveyed parcel geometry are incomplete.

**How was OCR evaluated?** Four hundred generated printed images across eight categories. Exact field recall was 90% for Kannada, 100% in six other categories and 0% for damaged text. These results do not establish accuracy on real records or handwriting.

**What does the backup prove?** The recording proves the rehearsed synthetic UI sequence. Automated regression tests separately exercise packet and approval rejection after evidence changes.

**Is this India's first?** No nationwide novelty claim has been established.

## Submission checklist

- Include repository URL, build instructions and the recorded WebM.
- Include screenshots and `artifacts/hackathon/rehearsal.json` with the submission if permitted.
- Check the event's required video length, format, team details, licenses and submission deadline separately. No event rubric has been supplied here.
- Do not submit secrets, private account data or `.env` files.
- Keep the backup video downloaded on the presentation device and test playback before judging.
- If the hosted service is cold, use the local rehearsal or backup recording.

## Evidence and claims

The current implementation status is maintained in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). Generated artifacts and recordings are ignored by Git. Attach the relevant files to the hackathon portal separately. A first-place result or a numeric judge score cannot be guaranteed.
