# LiRA: from demo to something that works in the real world

Written 12 December 2026, against problem statement 1.2. Presentation: 14 December.

## 1. The honest position

LiRA's idea is strong: it is built around telling **every co-heir**, which most land-record projects do not do. But today a determined applicant can still get an heir marked as heard when they were not. Fix that before adding anything.

No software has zero flaws, and I will not claim it. What we can promise: every known gap is either closed and tested, or written down.

## 2. Loopholes found in the current code

### Critical: these defeat the whole purpose

**Fixed on 12 December:** 1, 2 and 3, each with a test. 4 and 5 are still open.

| # | How someone cheats | Why it works today | Fix |
|---|---|---|---|
| 1 | Operator opens the desk keypad and "answers" for an heir | The simulator I built records a real confirmation (allowed wherever data is fictional) | Simulated answers never count; label them; hide the keypad outside practice mode |
| 2 | Presses **Call heirs now** on your Firebase version with no phone provider | A built-in fake phone answers, and heirs show "Heard and confirmed" | Fake phone only in practice mode |
| 3 | Records an "in-person statement" nobody gave | The operator alone can mark an heir confirmed; no code or witness is required | Require the heir's own code or a named referee, plus a second person |
| 4 | Gives a friend's number as "the heir's own" | A number labelled as the heir's own is trusted with no proof | Require the heir to prove identity (code by letter or visit); never COMPLETE on an unverified number |
| 5 | Leaves a daughter out of the family | LiRA only calls declared people | Require a family document cross-check; public notice in the village; watchlist |

### Serious

| # | Gap | Fix |
|---|---|---|
| 6 | One person types the guidance rate and sales count, so the loan ceiling can be inflated (the problem statement warns about overestimates) | Second person approves price inputs; attach the source; cap the ratio |
| 7 | A sealed pack still says VERIFIED after a later dispute or freeze | Verify page shows the file's **current** state and "superseded" |
| 8 | Operator skips or mistypes the survey number, so the watchlist never matches | Make survey identity required at case creation |
| 9 | Anyone can subscribe to any parcel and hold someone's file | Verify the subscriber's number by code; one hold per number; staff can dismiss with a reason |
| 10 | No SMS is actually sent, even with Twilio on: heads-up, alerts and omitted-heir warnings are records only | Real SMS or WhatsApp with registered templates |
| 11 | Nothing runs on its own: calls go out only when a button or an outside cron asks | Scheduler plus cron, and a "missed steps" alarm |
| 12 | After the silent duress key, the operator sees "protected" | Show the operator the same status as before |
| 13 | One admin can create both "two people" | Verified identity for reviewers |

## 3. Real-world situations

| What if... | Today | Needed |
|---|---|---|
| The heir never picks up | Retry, alternate number, letter, visit are **listed** | Letters and visits need an owner, a due date and proof |
| Wrong person picks up | Not detected | Identity code before any answer |
| Number switched off or changed | Counted as no answer | Ask other heirs; mark unreachable with evidence |
| Heir cannot use a keypad or is deaf | Staff call or visit | Voice answers with human review; WhatsApp; visit |
| Heir lives abroad | Indian mobiles only for live calls | International numbers, time zones, video check with staff |
| Heir does not understand Kannada | 5 languages | Check wording with native speakers |
| Heir disputes | File stays INCOMPLETE, referral offered | Track the referral to an outcome |
| Heir dies during the case | Death claim flagged | Open their branch for review |
| Applicant stops paying | Outreach continues | Keep |
| Operator takes a bribe | Two-person rule, fraud report | Random call-backs the operator cannot see |
| Internet drops in the village | Typing is kept | Offline intake that syncs later |
| Server sleeps (free hosting) | Jobs saved, not run | Cron and an alert |
| Lyzr or Twilio is down | Error shown | Queue and retry; manual path |

## 4. Make it truly agentic

The category is **Agentic AI**. Today the agents answer when a button is pressed; none plans or acts. That is the biggest weakness for judging.

**One new agent, the Case Manager** (Lyzr Manager Agent or SuperFlow):

1. Reads the file's state.
2. Chooses the next action: ask a question, collect a record, call, write a letter, refer.
3. Drafts it and, for anything that reaches a person, waits for staff approval.
4. Watches the result and plans again, with a visible trail of what it did and why.

It never decides heirship, price or deadlines; fixed rules do. Add on top: Lyzr Responsible AI policy, spending limits, the 50-attack test with published results, and a family helpline that answers "where is my file?".

A few agents that visibly work beat many that sit behind buttons.

## 5. Who benefits, and who pays

| Who | Gets | Pays |
|---|---|---|
| Family and co-heirs | Told, heard, a clear list of what is missing | **Nothing.** The problem statement itself points at those who charge families to read their own records |
| Bank / co-operative | A checked pack with range and confidence | Per pack (the main income) |
| Government | Fewer disputes, cleaner mutation files, reach statistics | Per completed file, or a licence |
| Desk operator | Fair pay whatever the result | Paid from the above |

The current tiers charge the applicant: change them. Do not promise profit. Measure cost per file (calls, AI, staff minutes) in a pilot and show the sum.

**Why it matters:** a February 2026 [Deccan Herald report](https://www.deccanherald.com/india/karnataka/kin-denying-women-land-share-karnataka-minister-krishna-byre-gowda-3895511) puts 49.06 lakh Karnataka plots in the names of people who have died, with family disagreement a large cause of delay. Read the article before quoting it.

## 6. Be honest with judges about

- **Government records.** LiRA has no live link to Bhoomi, Kaveri or e-Swathu, and I know of no open interface for it. Staff enter what the record says.
- **Phone rules.** India's rules on automated calls are tightening ([a vendor's summary](https://www.dograh.com/hub/blogs/trai-rules-ai-calls)); real use needs operator registration and an Indian number series. Confirm against TRAI.
- **One state.** Karnataka only. The problem statement says record systems vary: show how a second state would be added.

## 7. Go to the field (code cannot do this)

The problem statement lists six questions. In a few hours you can ask a bank branch, a village accountant and three families. Put their answers, with permission and no names, in your pitch.

## 8. GitHub

Similar public projects exist ([bhoomi-verify](https://github.com/gk-002/bhoomi-verify), [a mutation checker](https://github.com/ash29032006/SIH-land-records), [NIRVIVAAD](https://github.com/rguptaprofile/NIRVIVAAD---From-Disputed-to-Nirvivaad)). The search summaries did not mention any that contacts heirs and records their answers. That is your line; check it before claiming it.

To add: a README with a live link, a 60-second clip and an architecture picture; CI badges (a workflow already exists); CodeQL, secret scanning with push protection and Dependabot ([free on public repositories](https://docs.github.com/en/code-security/getting-started/github-security-features)); LICENSE, SECURITY.md, CONTRIBUTING.md; a tagged release; a "Known limits" page.

## 9. Order of work

- **12 December (tonight):** commit and push. Fix loopholes 1, 2, 3.
- **13 December morning:** loopholes 4, 6, 7, 8, 12. Deploy to Render. Field visits.
- **13 December afternoon:** real calls, scheduler, Case Manager agent.
- **14 December:** no new features. Test, record the video, rehearse.

Loopholes 5, 9, 10, 11 and 13 are partly done or go on the "Known limits" page if time runs out.

## 10. What I will need from you, when we reach it

1. Permission to commit and push.
2. A Render account.
3. A Twilio number and verified phones to call. Replace the keys posted in chat first.
4. Two or three real people who agree to receive test calls.
5. A licence choice (MIT is the usual one) and whether the repository is public.
6. What you learn in the field.


---

## 11. Second pass: the problem statement, sentence by sentence

| The statement says | LiRA today | Verdict |
|---|---|---|
| Records are hard for **families** to understand | Only staff sign in; a family sees nothing but a phone call | **Biggest miss** |
| Ownership, inheritance, mutation records | Family tree, heir outreach, document differences, post-mutation check | Good |
| **Boundary** records | Extent arithmetic only; no sketch, no neighbour, no survey follow-up | Weak |
| No credible valuation | Range and confidence, but from one person's typed inputs | Weak |
| Cannot be used as collateral; lenders stay away | A printed pack; no lender ever sees or answers it | Weak |
| VA, taluk, writer, lawyer each hold one piece | Only desk staff and DLSA have a role | Partial |
| Record systems vary by region | Karnataka only, built into the code | Weak |
| Prepare the case; authorities decide | Kept | Good |
| Questions to take into the field | Not done | **Missing** |

## 12. Three more holes (confirmed in the code, not in section 2)

| # | A judge asks | What happens today | Fix |
|---|---|---|---|
| 14 | "An heir says someone is missing. Then what?" | **Nothing can be done.** The family is entered once; there is no way to add a person. The file is stuck | Add a person after intake, re-run the rules, contact them; needs a second person |
| 15 | "A sister objects. Can they just start a new case without her?" | **Yes.** One operator can withdraw the case and open another; nothing links them | Survey number required at creation; one open case per parcel; earlier disputes follow the parcel; withdrawal of a disputed case needs two people |
| 16 | "Can two staff bury an objection?" | **Yes.** A later in-person "all correct", with a typed referee name, replaces it | An objection stays until that heir withdraws it, proven, or an authority's order is recorded |

## 13. Questions to rehearse

Some cannot be solved by software. Say so plainly; that reads as maturity.

| Question | Honest answer |
|---|---|
| "The applicant just goes to the taluk office and skips you." | Possible. LiRA helps only if the office or bank asks for its pack, or an heir is watching the parcel. That is a policy ask. |
| "How do you know the family list is true?" | We do not take the applicant's word: match it to the Revenue Department's family-tree certificate, ask every heir who is missing, and hold the file on any mismatch. **To build.** |
| "Do you read Bhoomi live?" | No. Staff enter the record; the owner of a signed copy can verify it on the Bhoomi portal. |
| "The family cannot read." | Voice in their language, and a visit. |
| "Who pays, and why would a bank?" | The bank pays for a checked file that saves its legal review time. **Not yet proven; ask a branch.** |
| "What if staff are corrupt?" | Two people, a log that shows changes, family sees their own file, random call-backs. Collusion is made visible, not impossible. |

A family-tree attestation is issued through Nadakacheri under the Tahsildar ([background](https://www.vaultproptech.com/blogs/how-to-get-family-tree-certificate)). Reports say it is now required for succession khata changes; check the circular itself. I found no public interface to Bhoomi.

## 14. Upgrades, in order

**A. Make the flow complete (nothing works end to end without these)**
1. Add a missing person after intake (14).
2. One case per parcel, survey number required, disputes follow it (15).
3. Objections stay until properly withdrawn (16).
4. Heir proves identity before a phone answer counts (4).
5. The family-tree certificate as the check on the declared family (5).

**B. Serve the family (the statement's first sentence)**
6. **"My land" page**: an heir opens it with a code sent to their phone; sees in plain Kannada, with read-aloud, what is recorded, what is missing, who was told, what to do next, and can object. No charge.

**C. Make value and lending credible**
7. Comparable sales entered with their source and reviewed by a second person (the app already has a comparables review; the new price screen ignores it).
8. A lender view: the bank opens the sealed pack, sees the file's current state, and records accept, reject or what is missing.

**D. Make it run by itself**
9. Scheduler, real SMS or WhatsApp, real calls.
10. The Case Manager agent (section 4).

**E. Proof**
11. Public link, red-team results, a "Known limits" page, field answers.

## 15. Progress, 12 December (evening)

Built and tested: items 1, 2, 3 and 6 of section 14. The family page needs a real phone provider outside practice mode (on a Twilio trial it rings listed numbers only). Still open: 4 (identity check before a phone answer counts), 5 (family-tree certificate), 7 to 11.
