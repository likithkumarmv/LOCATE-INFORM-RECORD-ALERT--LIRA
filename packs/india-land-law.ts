import officialSources from "./south-india-sources.json" with { type: "json" };

export const landLawGoals = ["inherit", "sell", "borrow", "keep"] as const;
export type LandLawGoal = typeof landLawGoals[number];

const transfer = "https://indiacode.gov.in/server/api/core/bitstreams/df9f8770-4efe-4cf9-85ba-1ea884649679/content";
const registration = "https://indiacode.gov.in/server/api/core/bitstreams/68fce2b6-753d-4b78-8552-27a40a4336fe/content";
const succession = "https://indiacode.gov.in/server/api/core/bitstreams/08b1e3ba-8e9d-4022-8cb7-b0b2ac577f3e/content";
const karnataka = "https://indiacode.gov.in/server/api/core/bitstreams/2b21d735-b27e-477e-ba6c-e088ba22c07f/content";

interface Reference {
  id: string; goals: LandLawGoal[]; jurisdiction: "IN" | "KA" | "AP" | "KL" | "TN" | "TS" | "PY";
  act: string; court?: string; sections: string[]; sourceUrl: string; use: string; check: string;
}

const references: Reference[] = [
  { id: "ap-ror", goals: ["inherit", "sell", "borrow", "keep"], jurisdiction: "AP",
    act: "Andhra Pradesh Rights in Land and Pattadar Pass Books Act, 1971", sections: ["3", "4", "5", "6", "7"],
    sourceUrl: "https://indiacode.gov.in/server/api/core/bitstreams/37046e3d-bf5a-48c1-b435-90b415cada06/content",
    use: "The published Act covers maintenance and amendment of records of rights, reporting acquisition of rights, and inspection and copies.",
    check: "Request the current Record of Rights and ask the recording authority about pending mutation or resurvey and the applicable version." },
  { id: "kl-survey-boundaries", goals: ["sell", "borrow", "keep", "inherit"], jurisdiction: "KL",
    act: "Kerala Survey and Boundaries Act, 1961", sections: ["6", "9", "10", "11"],
    sourceUrl: "https://indiacode.gov.in/server/api/core/bitstreams/139241b9-6ffd-43b4-a5ab-ca8abdf3086d/content",
    use: "These provisions concern survey notifications, recording undisputed or disputed boundaries, and appeals against survey orders.",
    check: "Ask the Survey and Land Records office for the applicable survey record, whether the village has completed resurvey, and the boundary review route." },
  { id: "tn-patta", goals: ["inherit", "sell", "borrow", "keep"], jurisdiction: "TN",
    act: "Tamil Nadu Patta Pass Book Act, 1983", sections: ["2", "3", "5", "8", "9", "10"],
    sourceUrl: "https://indiacode.gov.in/server/api/core/bitstreams/0d09e968-7da9-4e07-ac4d-f9df1d1b5d1b/content",
    use: "This Act defines its agricultural land scope and addresses the patta pass book, certain transfers, certified copies, credit entries, and changes after a death or transfer.",
    check: "Ask the Tahsildar which patta, transfer history and supporting documents apply. For a house-site, verify the appropriate record regime separately." },
  { id: "ts-bhu-bharati-rules", goals: ["inherit", "sell", "borrow", "keep"], jurisdiction: "TS",
    act: "Telangana Bhu Bharati (Record of Rights in Land) Rules, 2025", sections: ["5", "7", "8"],
    sourceUrl: "https://cdn.s3waas.gov.in/s3fa3a3c407f82377f55c19c5d403335c7/uploads/2025/04/2025041980.pdf",
    use: "The published rules describe procedures for registration-linked changes, mutation following a will or succession, and other mutation cases.",
    check: "Ask the Tahsildar which mutation procedure, land classification, supporting documents and supplementary notifications apply to this date and location." },
  { id: "ts-bhu-bharati-repeal", goals: ["inherit", "sell", "borrow", "keep"], jurisdiction: "TS",
    act: "Telangana Bhu Bharati (Record of Rights in Lands) Act, 2025", sections: ["23"],
    sourceUrl: "https://bhubharati.telangana.gov.in/assets/images/userManuals/Telangana_Gazette_Part_IV_B_Act_No_1_of_2025.pdf",
    use: "Section 23 repeals the 2020 Act and preserves the validity and enforceability of actions taken and decisions made while that Act was in force.",
    check: "Ask which regime applies to the dates of the transaction and any earlier mutation decision." },
  { id: "py-survey-boundaries", goals: ["sell", "keep", "inherit", "borrow"], jurisdiction: "PY",
    act: "Pondicherry Survey and Boundaries Act, 1967", sections: ["9", "10", "11"],
    sourceUrl: "https://revenue.py.gov.in/downloads/actsandrules/Revenue_Manual1_Part1_Acts.pdf",
    use: "The department's manual collects survey and boundary provisions, including the recording of boundaries and appeal procedures.",
    check: "Ask the Survey and Land Records Directorate for the applicable settlement or Chitta record and the procedure for a disputed survey entry." },
  { id: "py-settlement-amendment-2022", goals: ["inherit", "sell", "keep"], jurisdiction: "PY",
    act: "Puducherry Settlement (Amendment) Act, 2022", sections: ["1", "2", "3"],
    sourceUrl: "https://styandptg.py.gov.in/2022/SEPTEMBER/EXTRAORDINARYPART-II/1/54-PART-II%20dated%2029-09-2022.pdf#page=2",
    use: "The amendment adds a provision for automatic mutation of the approved Register of Rights upon receipt of a report under section 18, subject to the Act.",
    check: "Ask the settlement office whether it received the report and which prescribed time limit applies." },
  { id: "in-succession-applicability", goals: ["inherit"], jurisdiction: "IN",
    act: "Hindu Succession Act, 1956", sections: ["2", "6", "8", "15"], sourceUrl: succession,
    use: "These provisions address the Act's applicability, coparcenary interests and categories of intestate succession.",
    check: "Ask which succession law applies, whether there is a will, the date of death and what evidence is needed for other heirs." },
  { id: "in-will-form", goals: ["inherit"], jurisdiction: "IN",
    act: "Indian Succession Act, 1925", sections: ["57", "58", "63"],
    sourceUrl: "https://indiacode.gov.in/server/api/core/bitstreams/41509b2e-8cd2-4c49-ade6-828777492d8c/content",
    use: "These provisions concern the scope of testamentary provisions and execution of unprivileged wills.",
    check: "Ask a qualified adviser which testamentary provisions apply and what the relevant office requires for this will." },
  { id: "in-mutation-title-2023", goals: ["inherit", "sell", "keep"], jurisdiction: "IN",
    act: "P. Kishore Kumar v. Vittal K. Patkar, 2023 INSC 1009", court: "Supreme Court of India", sections: ["paragraph 13"],
    sourceUrl: "https://api.sci.gov.in/supremecourt/2011/10304/10304_2011_5_1501_48291_Judgement_20-Nov-2023.pdf#page=11",
    use: "The Supreme Court reiterated that a mutation entry in revenue records does not itself confer title.",
    check: "Ask a qualified adviser what independent evidence is needed to establish the claimed interest if title is disputed." },
  { id: "in-sale-instrument", goals: ["sell"], jurisdiction: "IN",
    act: "Transfer of Property Act, 1882", sections: ["54"], sourceUrl: transfer,
    use: "Section 54 defines a sale of immovable property and addresses the required form of transfer. A contract for sale does not itself create an interest in or charge on the property.",
    check: "Ask which deed and registration steps apply after resolving parcel, extent and encumbrance discrepancies." },
  { id: "in-registration", goals: ["sell", "borrow"], jurisdiction: "IN",
    act: "Registration Act, 1908", sections: ["17", "49"], sourceUrl: registration,
    use: "These provisions address compulsory registration and consequences of non-registration, subject to the statutory exceptions and proviso.",
    check: "Confirm the instrument type, local amendments and applicable requirements with the Sub-Registrar." },
  { id: "in-mortgage", goals: ["borrow"], jurisdiction: "IN",
    act: "Transfer of Property Act, 1882", sections: ["58", "59"], sourceUrl: transfer,
    use: "These provisions define mortgage types and address the form of different mortgages, including a distinct rule for deposit of title deeds.",
    check: "Ask the lender for its current collateral checklist and ask an adviser to verify the mortgage form and local requirements." },
  { id: "in-agricultural-security", goals: ["borrow"], jurisdiction: "IN",
    act: "SARFAESI Act, 2002", sections: ["31(i)"],
    sourceUrl: "https://indiacode.gov.in/server/api/core/bitstreams/f87a5734-d3ee-4515-b98b-9d7730e364d2/content",
    use: "Section 31(i) excludes security interests created in agricultural land from that Act's application.",
    check: "Ask a qualified adviser to verify the land classification and enforcement rules. Ask the lender separately whether it accepts the collateral." },
  { id: "ka-records-mutation", goals: ["inherit", "sell", "keep"], jurisdiction: "KA",
    act: "Karnataka Land Revenue Act, 1964", sections: ["127", "128", "129", "133", "134"], sourceUrl: karnataka,
    use: "These sections address the Record of Rights, reporting changes, mutation and disputed entries, the rebuttable presumption for certain entries and obtaining certified copies.",
    check: "Ask the revenue office for the certified entry, mutation status, and the process for recording or disputing a discrepancy." },
  { id: "ka-land-use", goals: ["keep", "sell"], jurisdiction: "KA",
    act: "Karnataka Land Revenue Act, 1964", sections: ["95"], sourceUrl: karnataka,
    use: "Section 95 addresses agricultural land uses and the procedure for other uses.",
    check: "Ask the authority to confirm the recorded land use and applicable permissions before any proposed change of use." },
  { id: "ka-agricultural-transfer", goals: ["sell", "borrow", "keep"], jurisdiction: "KA",
    act: "Karnataka Land Reforms Act, 1961", sections: ["80"],
    sourceUrl: "https://indiacode.gov.in/server/api/core/bitstreams/e7401747-d4f8-4e60-a453-0d4fc1dc2065/content",
    use: "Check the agricultural land transfer provision together with its applicable amendments and exceptions.",
    check: "Ask a qualified local adviser to verify the version for the transaction date and any restrictions related to the land or parties." },
  { id: "ka-2020-reforms-amendment", goals: ["sell", "borrow", "keep"], jurisdiction: "KA",
    act: "Karnataka Land Reforms (Second Amendment) Act, 2020 (Karnataka Act 56 of 2020)", sections: ["1"],
    sourceUrl: "https://prsindia.org/files/bills_acts/acts_states/karnataka/1962/1962Karnataka10.pdf",
    use: "The published amendment sets different deemed commencement dates for different provisions.",
    check: "Ask which version and savings provisions apply to the transaction date. Use later Gazette amendments if relevant." },
];

export function landLawReferences(jurisdiction: string, goal: LandLawGoal, query = "") {
  const matching = references.filter(row => row.goals.includes(goal) && (row.jurisdiction === "IN" || row.jurisdiction === jurisdiction));
  const terms = query.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const items = matching.filter(row => terms.every(term => [row.act, row.use, row.check, ...row.sections].join(" ").toLowerCase().includes(term)))
    .map(({ goals: _goals, act: title, ...reference }) => {
      void _goals;
      return { ...reference, title, authorityType: reference.court ? "JUDGMENT" : "LEGISLATION" };
    });
  return {
    jurisdiction, goal, sourceCheckedOn: "2026-12-14",
    coverage: !matching.length ? "NO_COVERAGE_FOR_GOAL" as const :
      jurisdiction === "KA" ? "SELECTED_CENTRAL_AND_KARNATAKA" as const :
      matching.some(row => row.jurisdiction !== "IN") ? "SELECTED_CENTRAL_AND_LOCAL" as const : "SELECTED_CENTRAL_ONLY" as const,
    status: "SOURCE_REFERENCE_ONLY" as const,
    applicability: "Confirm the transaction or succession date, location, land class and applicable amendments or exceptions with a qualified local adviser.",
    history: "This catalog links to selected published texts. It does not resolve point-in-time law or certify amendment completeness for 2020–2026.",
    items,
    sourceDirectory: officialSources.filter(([, state]) => state === jurisdiction)
      .map(([id, , kind, url]) => ({ id, kind, url })),
  };
}

