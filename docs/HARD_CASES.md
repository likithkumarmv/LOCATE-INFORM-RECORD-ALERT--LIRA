# Hard cases: real reports against LiRA (13 December 2026)

Reports are as the search summarised them; open the link and read it before quoting one to a judge. Every case is an automated test in `tests/upgrades.test.ts` ("hard case: ...").

| # | What was reported | What we tried on LiRA | Before today's fix | Now |
|---|---|---|---|---|
| 1 | [Family tree left out the sisters](https://lawchronicle.com/article/supreme-court-restores-criminal-proceedings-over-alleged-forged-family-tree-and-partition-deed-rules-civil-suit-is-no-bar) | A left-out daughter subscribes after her brother's file is already open | Not held | Held |
| 2 | Same report | Her alert is ignored for days | Vanished | Stays until a central reviewer releases it |
| 3 | [Fake death certificate](https://www.tribuneindia.com/news/himachal/palampur-land-scam-fake-death-certificate-used-to-claim-disputed-land), [officials suspended in Mysuru](https://starofmysore.com/issuance-of-fake-death-certificate-family-tree-former-t-narasipur-revenue-inspector-two-village-administrative-officers-suspended/) | One desk worker marks a living sister dead | She was never contacted | Stays listed until a central reviewer confirms |
| 4 | Same | Someone who answered the phone is marked dead | Allowed | Refused |
| 5 | [Minor's share sold without court permission](https://rawlaw.in/supreme-court-minor-can-repudiate-guardians-sale-by-conduct-no-need-for-separate-suit-to-set-aside-voidable-transaction-court-restores-trial-courts-decr/) | Desk ticks "court order seen" alone | Figures unlocked | Central reviewer only |
| 6 | Granted (PTCL) land sold | Record says granted or stayed, land form leaves it out | Figures shown | Blocked |
| 7 | [Forged record used for a bank loan](https://www.thehansindia.com/news/cities/bengaluru/fake-site-documents-used-to-secure-70-lakh-loan-fir-filed-against-borrower-former-bank-officials-1085889) | Desk flags suspected forgery, asks for a loan figure | Figure shown | Blocked |
| 8 | Same | Desk quietly unticks a court case, grant or forgery flag | Allowed | Central reviewer only |
| 9 | Inflated values to lenders | Land size raised after the second check | Old approval kept | Approval lapses |
| 10 | [Owner impersonated](https://indiankanoon.org/doc/175826641/) | One phone number given for two sisters | Accepted silently | Raised for two people to settle |
| 11 | [Men denying women their share](https://www.deccanherald.com/india/karnataka/kin-denying-women-land-share-karnataka-minister-krishna-byre-gowda-3895511) | A sister objects, then is opted out of calls | Objection disappeared | Objection stays |
| 12 | Same | "All is fine" later from the same phone | Already held | Held |
| 13 | [Daughter of a void second marriage keeps a share](https://www.scconline.com/blog/post/2026/11/02/inheritance-rights-daughter-from-void-marriage-section-16-hma-karnataka-hc/) | Two wives and a daughter | Already all contacted | Held |
| 14 | Same land in two files | "042" for "42" | Second file opened | Refused |
| 15 | Insider and outsider attacks | Self-approval, strangers, numbers typed into field notes | Phone and ID numbers kept in notes | Removed |

Also: [a Gadag family says lenders registered a sale deed instead of a mortgage](https://www.thehansindia.com/karnataka/moneylenders-seize-5-acre-land-worth-crores-over-rs-17-lakh-loan-1089260). LiRA can only warn; the warning is now on the family page and beside the price.

## Attacks on the running app
Sixteen outside attempts were refused: no sign-in, made-up token, reading the secrets file, another website's host or origin, the internal task route, the phone-only port, a guessed payment code, an oversized upload, and repeated sign-in guesses (slowed after six).

## Still open: no software in this app stops these
- A daughter whom nobody lists, who never subscribes, and who is on no record the desk reads.
- A forged paper that looks genuine. A person must check it at Bhoomi and Kaveri.
- A person holding a sister's phone, if staff also accept that identity. The acceptance keeps no evidence.
- A desk operator and a central reviewer acting together.
- The same village spelled two ways, when no ULPIN is entered.
- One person subscribing alerts from many phones to hold a neighbour's file (each is released by hand).

## A choice that differs from the upgrade document
It said a watchlist alert should clear itself after 72 hours. That let anyone win by waiting, so it now stays until a person releases it.
