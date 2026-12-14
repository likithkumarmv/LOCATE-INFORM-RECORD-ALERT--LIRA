# Problem statement 1.2, line by line (updated 13 December 2026)

**Status:** Solved = the app does it · Partly = it does it with a stated limit · Yours = only a person can do it.

| Line in the statement | What LiRA does now | Still open | Status |
|---|---|---|---|
| Records are hard to understand for families | "Understand your record": 13 RTC columns, a tick-what-is-true check, read aloud; "My family's land" explains their own file | Kannada and English only; not checked by a native speaker | Partly |
| Rural property rarely has a credible valuation | Range and confidence worked out from registered sales that staff list by deed number; family, old, repeated and scattered sales do not count; a second person confirms the rate | Deeds are typed, not fetched from Kaveri | Partly |
| So it cannot be used as collateral and lenders stay away | Bank pack; a 7 day link a bank opens, sees what is settled and open, and answers; no figure leaves while the file is incomplete | No bank has used it | Partly |
| Passed down without formal partition | Family intake with branches; three routes explained (names, divide, release) | The mutual "who farms which part" is not recorded | Partly |
| Record still shows a dead parent | Mutation checklist, office steps, post-mutation check that nobody was dropped | Nothing is filed automatically: no public API | Solved for preparation |
| VA, taluk office, writer and lawyer each hold one piece | One file; a link for the village accountant, surveyor, advocate or bank, with their answers in one place | No document-writer role | Partly |
| Cannot sell, inherit or pledge; moneylenders; disputes for years | Objections block figures; legal-aid route; KCC route; warning against sale deeds as security | Disputes are still decided by offices and courts | Partly |
| Co-heirs, including those who left the village | Calls in five languages, missed call, family page, late watchlist alert | Real calls need a phone provider | Partly |
| Few comparable transactions | Confidence drops with few sales; with scattered sales only the government rate is used | | Solved |
| Avoid overestimates that harm borrowers | Lower extent, lower rate reading, multiplying deductions, hard blocks, approval lapses when land changes | | Solved |
| Record systems vary by region | Record name and inheritance law for every state | Record checks are Karnataka's | Partly |
| Ownership stays with authorities and courts | No title or share is decided | | Solved |
| Every valuation has a range and confidence | Yes | | Solved |
| Agentic AI | Planner agent orders the steps and consults other agents; a person presses each step | Agents do not act without a person, on purpose | Solved for this design |
| Field questions 1-6 and "following the money" | "Field findings" page | Nobody has been asked yet | Yours |

## What a study already says (use as background, not as your own field work)
[IIHS, Evaluation of Quality of Land Records, Karnataka](https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/20250730596089689.pdf): a draft for discussion; village survey of two villages, 50 parcels each.

| Your question | What it found |
|---|---|
| Records in a dead person's name | About 48 lakh dead people named in RTCs (statewide proxy) |
| Where records disagree | 25% of owners reported some error; 16% had not applied to correct it (as the study words it) |
| Partition | 53% of parcels have several owners; 44% split by mutual understanding that is not on any map |
| Loans and courts missing from the record | 47% of owners had loans, and the study says 36% of loans show in the RTC; 9% of parcels had a court case, noted in the RTC in 1% |
| How long disputes take | Of pending revenue court cases, 36% are 1 to 5 years old and 12% are older |
| What a family spends | Of those who applied for mutation, 9% visited offices more than five times |

## Three days
| Day | You | Me |
|---|---|---|
| 13 Dec | Gemini key; talk to families | Done today: record explainer, sale-based price, professional links, agent steps |
| 14 Dec | Render account; talk to one bank branch; a Kannada speaker reads the screens | Put it online; real phone call; fix wording |
| 15 Dec | Enter field answers; record the video | Fix what the rehearsal breaks; no new features after midday |

## No software here can do these
Decide ownership. Make a bank lend. Read a government registry that offers no public access. Catch a forged paper that looks genuine. Find a daughter whom nobody names and who never asks.

## Get real proof in one day (10 minutes per person)
Ask 5 to 10 people in families with land, and one bank or cooperative staff member. Use a phone once the app is online, or your laptop.

| Ask them to | Watch for |
|---|---|
| Open "Understand your record" and tick what is true for their land | Do they understand the advice without help? |
| Say what column 11 means, in their own words | Do they learn that blank does not mean no loan? |
| Look at "Real cases" and say if one is like theirs | Which trouble is common where they live |
| Press "I understood", "Some of it" or "I did not" | This is counted on Field findings |

Then enter their answers to your six questions in **Field findings**. Tell them it is a student project, not a government service, and do not write down names or numbers.

ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿ: "ಇದು ವಿದ್ಯಾರ್ಥಿ ಯೋಜನೆ, ಸರ್ಕಾರಿ ಸೇವೆ ಅಲ್ಲ. ಈ ಪುಟ ನಿಮಗೆ ಅರ್ಥವಾಯಿತೇ? ನಿಮ್ಮ ಜಮೀನಿನಲ್ಲಿ ಇಂತಹ ತೊಂದರೆ ಇದೆಯೇ?"

## Added after this table (13 December, later)
Every paper explained (mutation register, akarband, tippan, phodi, 11E, encumbrance certificate) · Kannada read-aloud through Sarvam · printable inheritance application and family tree (names never leave the browser) · partition proposal checked against the land · dispute diary with days open and a next step · links for the taluk office, document writer and bank appraiser (an appraiser can only lower a figure, and only after a reviewer accepts it) · Maharashtra as a second state: 7/12 explainer, hectare entry, Talathi checklist, no Karnataka bank rules.

Still Karnataka-only: the deep record checks. Maharashtra's facts come from search summaries of private sites and need an advocate's check.
