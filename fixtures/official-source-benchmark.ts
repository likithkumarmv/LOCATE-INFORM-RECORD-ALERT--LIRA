// Expected sources and page numbers were read from the government publications.
export const retrievalQuestions: ReadonlyArray<{
  id: string; queries: readonly (string | readonly [query: string, page: number])[];
}> = [
  { id: "ap-land-records", queries: [
    "Where can I look up land ownership on MeeBhoomi?", "Where do I check if Aadhaar and Khata are linked?",
    "How do I view property dues in the electronic passbook?", "Mee Bhoomi online records launch 2015",
    "Where is the Revenue Collectorate for this Mee-Bhoomi service?",
  ] },
  { id: "ap-revenue-services", queries: [
    "How can I correct my current Adangal?", "Where is the list for adding a survey number in Adangal?",
    "Which office issues a duplicate Pattadar Passbook?", "Application for replacing an e-passbook",
    "Where is the occupancy rights certificate for Inam lands listed?", "Which service lists ROR 1B?",
    "What is the single-window land conversion service?", "MeeSeva manual and computerized Adangal",
  ] },
  { id: "ka-bhoomi-district", queries: [
    "Where can I get the RTC mutation extract?", "How do I check mutation status using an acknowledgement number?",
    "Are old manual RTCs digitised under Bhoomi?", "Which Karnataka kiosk accepts mutation applications?",
    "Can I get a Tippan at a land-record kiosk?", "Can Gram Panchayats issue RTCs?",
    "Which year was Bhoomi inaugurated?", "Bhoomi monitoring cell location",
  ] },
  { id: "kl-erekha-district", queries: [
    "Where can I browse E-Rekha cadastral survey records?", "Erekha online cadastral directory",
    "Who is the Deputy Director of Survey in Idukki?", "Where is the survey office in Painavu?",
    "Which department maintains the cadastral data?", "What is the location of the Kuyilimala survey office?",
  ] },
  { id: "tn-land-services-2026", queries: [
    ["What does the Integrated Land Record include?", 1], ["Can I see patta transfer history from 2016?", 1],
    ["Where can I find a Field Measurement Book and Chitta together?", 1],
    ["When did NIC Tamil Nadu launch the additional Tamil Nilam land record services?", 1],
    ["Patta transfer history by survey number for private land", 1], ["Where can I find the ILR?", 1],
  ] },
  { id: "py-land-records", queries: [
    "Can I see the Settlement and Chitta registers in Nilamagal?", "Who maintains the Nilamagal public application?",
    "Where is the Revenue Complex in Saram?", "Can the public look up a Puducherry Chitta register?",
  ] },
  { id: "py-service-directory", queries: [
    "Which site is listed for Puducherry encumbrance certificates?", "epathirapathivu land registration service",
    "Puducherry guideline register value for lands", "regnec Puducherry property certificate",
  ] },
  { id: "py-survey-directorate", queries: [
    "Which Directorate can demarcate survey boundaries?", "Who issues certified settlement extracts under rule 20?",
    "Where do I get certified FMB copies and village maps?", "Measurement of subdivisions and separate patta",
    "Who can rectify an erroneous entry under section 23?", "Transfer of Kudiyiruppu patta",
  ] },
  { id: "py-settlement-amendment-2022", queries: [
    ["Automatic mutation after receipt of a section 18 report", 2], ["Puducherry Settlement Amendment Act 2022", 2],
    ["Mutation of an approved Register of Rights within a prescribed time limit", 2],
    ["Which amendment inserted subsection 2A in section 19?", 2],
    ["Does Act 5 of 2022 amend clause ii of section 21?", 2],
  ] },
  { id: "ts-bhu-bharati-index", queries: [
    "Government orders 36 and 39 on the same page", "తెలుగు", "Bhu Bharati User Manuals FAQ",
  ] },
  { id: "ts-bhu-bharati-commencement", queries: [
    ["Which notification sets the date of commencement of the Act?", 1],
    ["Which order brings the Act into force on the 14th day of April?", 1],
    ["G.O. Ms. No. 36 date of commencement", 1],
  ] },
  { id: "ts-bhu-bharati-act", queries: [
    ["Which provision repealed the 2020 Pattadar Pass Books Act?", 23],
    ["Were decisions made under the 2020 law still valid and enforceable?", 23],
    ["Where did the Act replace Dharani Portal with RoR Portal?", 23],
    ["Bhudhaar Cards both temporary and permanent", 15],
    ["Presumption of correctness of Record of Rights until contrary proved", 17],
    ["Source of definition of Record of Rights manually or electronically", 6],
    ["Registration of a transfer in nonagricultural or abadi land", 11],
  ] },
  { id: "ts-bhu-bharati-rules", queries: [
    ["Procedure for mutation in cases of will and succession", 7],
    ["Missing entry market value below five lakhs competent authority", 15],
    ["Schedule B stamp duty percentage", 16], ["Village accounts incorporated electronically after mutation", 12],
    ["Registration and mutation sale gift mortgage exchange partition", 4],
    ["Procedure for regularisation of unregistered transactions", 5],
    ["What are the rules for certified copies of public documents?", 11],
    ["When is the second appeal to the District Collector due?", 13],
    ["Land entry rectification if there is a wrong entry", 2],
  ] },
];

// The quoted literal phrases are absent or refer to another jurisdiction.
export const absentPhrases = [
  'Resolve a "ZQ9-44" land record', 'What is the "interplanetary cadastral registry" process?',
  'Where is the "universal title guarantee number" found in these publications?',
  'What does "blockchain purchase licence" mean for a land record?',
  'Does the "expedited underwater survey tribunal" accept corrections?',
];

export const otherStatePhrases = {
  AP: "Integrated Land Record", KA: "Settlement Amendment Act", KL: "Bhu Bharati",
  TN: "Bhoomi Monitoring Cell", TS: "Kudiyiruppu patta", PY: "Karnataka Bhoomi",
} as const;
