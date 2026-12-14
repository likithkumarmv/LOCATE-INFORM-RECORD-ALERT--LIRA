# "LiRA 2.0" upgrade document: every point and its status

13 December 2026. Presentation: 14 December.

**Marks:** B1/B2/B3 = built in code, batch 1, 2 or 3 · HAVE = already in the app · YOU = needs your account, money or a person · LATER = too large for one day · NO = deliberately not done, with the reason.

## Legal rules (nine)
| # | Point | Mark |
|---|---|---|
| 1 | Christian probate no longer mandatory (checked: true) | B1 |
| 2 | 5 gunta / 3 gunta (Udupi, UK, DK) conversion limit; repeated 11E splits | B1 (limit) · LATER (11E history) |
| 3 | PTCL land: hard block until permission is recorded | B1 |
| 4 | Kharab split needs Akarband and Tippan | B1 |
| 5 | e-Swathu: registrability check, e-Aasthi routing, 30-day EO appeal | B1 |
| 6 | BSA 63(4): fill Part A device and key data; Part B signatory | B1 (Part A) · YOU (expert, Cloud KMS) |
| 7 | State-bound succession rules | HAVE (Karnataka only) · LATER (other states) |
| 8 | 30-year EC, mother deed, CERSAI, KACOMPA charge, court search | B1 |
| 9 | SARFAESI depends on actual use | B1 (warning and field check) · YOU (satellite) |

## Protecting families
| # | Point | Mark |
|---|---|---|
| 10 | Friend's phone: a key press may object but never completes a file without identity proof | B2 |
| 11 | Distress key must not show "protected" to the desk | B2 |
| 12 | 14-day wait before a share give-up can be confirmed | B2 |
| 13 | Minor: guardian needed; no sale or loan figure without a court order | B2 |
| 14 | No fees from families (remove the 299 and 499 tiers) | B1 |

## Protecting offices, banks and LiRA
| # | Point | Mark |
|---|---|---|
| 15 | "Private, not a government or Form 21 notice" on papers and calls | B1 |
| 16 | "Draft for an advocate to verify" on bank and appeal packs | B1 |
| 17 | TRAI: DLT registration, typed templates, declared calling (Exotel) | YOU (about Rs 5,900 and an operator) |
| 18 | Public seal check shows today's state, not just the sealed one | B2 |
| 19 | Watchlist: soft 72-hour flag until checked; 6-month renewal | B2 |
| 20 | One admin making both approvers | LATER: needs verified staff identity |
| 21 | One case per parcel by ULPIN as well as survey details | B2 · LATER (LGD village codes) |
| 22 | Data rights: no erasure while disputed or frozen; 1-year logs; 72-hour breach | B2 (erasure) · HAVE (runbook) |

## Value and lending
| # | Point | Mark |
|---|---|---|
| 23 | Defect deductions multiply, not add | B1 |
| 24 | Second person approves the guidance value; 10% and 20% gap gates | B2 |
| 25 | Rs 2 lakh collateral-free route | HAVE |
| 26 | Data export for a lender (ULI / AgriStack style) | B3 |
| 27 | Satellite, soil, mandi prices, cash-flow check | YOU (Copernicus account) · LATER |

## Agentic and Lyzr
| # | Point | Mark |
|---|---|---|
| 28 | Case planner that picks the next lawful step | B3 (fixed rules decide) |
| 29 | SuperFlow drawn and running | YOU (needs the online link) |
| 30 | Statutory clock | B3: shows days since the date you typed; never states a last date (LiRA does not compute deadlines) |
| 31 | Collusion sentinel | HAVE (shared numbers, operator rates) |
| 32 | Neo4j graph, Cognis memory, private MCP server, A2A bank and DLSA agents | YOU / LATER |
| 33 | Lyzr Responsible AI and Agent Simulation | YOU (Studio settings, SDK) |

## Services and roadmap
| # | Point | Mark |
|---|---|---|
| 34 | Cloud Run, Upstash, Langfuse, Rekor | YOU. Render stays: Cloud Run needs a billing card |
| 35 | Bhashini, Sarvam document reading, PaddleOCR | YOU / LATER |
| 36 | DigiLocker, Aadhaar offline check, eSign | YOU (onboarding). B2 records which proof was seen |
| 37 | Gemini free tier trains on data: synthetic only | HAVE (off for real data) |
| 38 | DIGIPIN postal address | LATER |
| 39 | Rotate pasted keys; add a licence | YOU |
| 40 | Advocate sign-off of notes and languages; 15-20 shadow cases | YOU |

## Read before quoting the document
Its figures are mostly from private sites. Unit costs and margins are its estimates, not measured here.

## Second pass (13 December, later)
Built: scan-to-pay test page (no money moves; own code, no outside repository run) · law pack for 28 states and 8 union territories · case planner as a seventh Lyzr agent that may only use steps the fixed rules allow, and picks up to two specialists to ask · DIGIPIN from the GPS pin · family graph download for Neo4j · warning for earlier split sketches · two false watchlist matches silence a subscription.

### What was looked up, and what was not
| Looked up on the web | Not looked up (advocate must confirm) |
|---|---|
| Probate optional (2025 repeal) · 3/5 gunta conversion floors (secondary sources, district lists differ on Kodagu) · Uttarakhand UCC in force · Gujarat and Assam codes passed, start date not found · Muslim law on farm land: Tamil Nadu amendment; Kerala and Andhra less certain · Scheduled Tribes outside the Hindu Succession Act · Section 22 applies to farm land | Every other state-specific rule, including UP section 108 order, Delhi section 50, Goa, Puducherry, Article 371A/G, and all land-revenue procedure outside Karnataka |

The land checks (survey, PTCL, conversion, office steps) are Karnataka's. No software check can promise that every rule of every state is followed; only a lawyer in that state can sign that.

### Still open
Lyzr agent ID for the case planner (instructions in LYZR_UPGRADE_AGENTS.md) · Neo4j password in .env (button: Send to Neo4j) · LGD village codes · stopping one admin from making both approvers · satellite, DLT, DigiLocker, Cloud KMS, SuperFlow, Lyzr safety and simulation, online hosting · advocate and language review.
