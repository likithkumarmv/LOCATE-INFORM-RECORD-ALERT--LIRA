/**
 * Which law governs inheritance of farm land, state by state. LiRA never divides shares, and it contacts every possible
 * heir whatever this says; the pack only tells staff which law applies and what an advocate must confirm.
 * "checked" names what was actually looked up (13 December 2026). Everything else is the central law, not verified for local variation.
 */
export const stateCodes = ["AP", "AR", "AS", "BR", "CG", "GA", "GJ", "HR", "HP", "JH", "KA", "KL", "MP", "MH", "MN", "ML", "MZ", "NL", "OD", "PB", "RJ", "SK", "TN", "TS", "TR", "UP", "UK", "WB",
  "AN", "CH", "DD", "DL", "JK", "LA", "LD", "PY"] as const;
export type StateCode = typeof stateCodes[number];
const names: Record<StateCode, string> = { AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CG: "Chhattisgarh", GA: "Goa", GJ: "Gujarat", HR: "Haryana", HP: "Himachal Pradesh",
  JH: "Jharkhand", KA: "Karnataka", KL: "Kerala", MP: "Madhya Pradesh", MH: "Maharashtra", MN: "Manipur", ML: "Meghalaya", MZ: "Mizoram", NL: "Nagaland", OD: "Odisha", PB: "Punjab", RJ: "Rajasthan",
  SK: "Sikkim", TN: "Tamil Nadu", TS: "Telangana", TR: "Tripura", UP: "Uttar Pradesh", UK: "Uttarakhand", WB: "West Bengal", AN: "Andaman and Nicobar Islands", CH: "Chandigarh",
  DD: "Dadra and Nagar Haveli and Daman and Diu", DL: "Delhi", JK: "Jammu and Kashmir", LA: "Ladakh", LD: "Lakshadweep", PY: "Puducherry" };
/** Where Muslim personal law was extended to farm land by state amendment; elsewhere section 2 of the 1937 Act leaves farm land out. */
const shariatOnFarmLand: StateCode[] = ["TN", "KL", "AP"];
const tribalMajority: StateCode[] = ["AR", "ML", "MZ", "NL", "LD"];

/** What the main land record is commonly called, so a family recognises the paper. Blank where not sure. */
const recordNames: Partial<Record<StateCode, string>> = { KA: "RTC (Pahani)", MH: "7/12 extract", GJ: "7/12 extract (Satbara)", UP: "Khatauni", UK: "Khatauni", TN: "Patta and Chitta", AP: "Adangal and 1-B",
  TS: "Pahani (Bhu Bharati)", PB: "Jamabandi", HR: "Jamabandi", RJ: "Jamabandi", HP: "Jamabandi", BR: "Khatiyan", JH: "Khatiyan", WB: "Khatian", OD: "Record of Rights (Khatian)", MP: "Khasra and B-1", CG: "Khasra and B-1" };

export function jurisdiction(input: { state?: StateCode; religion?: string; scheduledTribe?: boolean; agricultural?: boolean }) {
  const state = input.state ?? "KA", religion = input.religion ?? "UNKNOWN", farm = input.agricultural !== false;
  const hindu = ["HINDU", "SIKH", "JAIN", "BUDDHIST"].includes(religion);
  const notes: string[] = [];
  let law = hindu ? "LAW_HSA" : religion === "MUSLIM" ? "LAW_MUSLIM" : ["CHRISTIAN", "PARSI"].includes(religion) ? "LAW_ISA" : "LAW_UNCONFIRMED";
  if (state === "GA") { law = "LAW_GOA"; }
  else if (input.scheduledTribe) { law = "LAW_TRIBAL_CUSTOM"; notes.push("NOTE_ST_EXCLUDED"); }
  else if (state === "UK") { law = "LAW_UK_UCC"; }
  else if (religion === "MUSLIM" && farm) notes.push(shariatOnFarmLand.includes(state) ? "NOTE_SHARIAT_FARM" : "NOTE_SHARIAT_NOT_FARM");
  if (state === "UP" && farm && !input.scheduledTribe) { law = "LAW_UP_REVENUE"; notes.push("NOTE_UP_ORDER"); }
  if (state === "DL" && farm) notes.push("NOTE_DELHI_CONFLICT");
  if (state === "PY") notes.push("NOTE_PY_RENONCANT");
  if (state === "AS" || state === "GJ") notes.push("NOTE_UCC_NOT_NOTIFIED");
  if (state === "NL" || state === "MZ") notes.push("NOTE_ART_371");
  if (tribalMajority.includes(state) && !input.scheduledTribe) notes.push("NOTE_ASK_TRIBE");
  // Only Karnataka's Hindu path is built into the contact-list rules; every other combination goes to an advocate.
  const needsAdvocate = !(state === "KA" && law === "LAW_HSA" && !notes.length);
  return { state, name: names[state], law, notes, needsAdvocate, ...(recordNames[state] ? { recordName: recordNames[state] } : {}) };
}
export const stateName = (code: StateCode) => names[code];

/** Preliminary intake prompts only. A state-qualified reviewer must validate the route and current requirements. */
export function stateWorkflow(state: StateCode, goal = "inherit") {
  const records: Partial<Record<StateCode, string[]>> = {
    KA: ["RTC (Pahani)", "mutation record", "survey sketch"],
    TS: ["Pahani", "record of rights", "mutation record"],
    MH: ["7/12 extract", "mutation record", "survey sketch"],
    TN: ["Patta and Chitta", "mutation record", "survey sketch"],
    UP: ["Khatauni", "mutation record", "survey sketch"],
  };
  const local = {
    KA: { portal: "https://landrecords.karnataka.gov.in/service2", channel: "Bhoomi and the taluk survey office", survey: "Ask whether a survey correction, phodi or an 11E sketch is needed." },
    TS: { portal: "https://bhubharati.telangana.gov.in/knowLandStatus", channel: "Bhu Bharati and the mandal revenue office", survey: "Compare the Pahani with the current record of rights and ask about any migration discrepancy." },
    MH: { portal: "https://mahabhumi.gov.in/mahabhumilink", channel: "Mahabhumi and the local land records office", survey: "Compare the 7/12 with the mutation entry and ask whether official measurement is needed." },
    TN: { portal: "https://eservices.tn.gov.in/", channel: "Tamil Nadu land e-services and the taluk office", survey: "Compare the Patta and Chitta with the Field Measurement Book sketch." },
    UP: { portal: "https://upbhulekh.gov.in", channel: "UP Bhulekh and the tehsil office", survey: "Compare Khatauni, the parcel reference and the relevant mutation entry." },
  } as const;
  const route = local[state as keyof typeof local];
  const goalQuestion = goal === "borrow" ? "Ask the lender and local reviewer what papers they require and verify encumbrance records."
    : goal === "sell" ? "Ask the local reviewer to check the ownership chain, co-owner objections and encumbrances."
    : "Ask the local reviewer to check the succession route and what relationship and death records the office requires.";
  return { state, stateName: names[state], records: records[state] ?? ["current record of rights", "mutation record", "survey sketch"],
    status: "REVIEW_REQUIRED" as const, legalReviewRequired: true, registryConnected: false,
    channel: route?.channel ?? "Competent local land records office", portal: route?.portal ?? null,
    steps: [
      { code: "RECORDS", prompt: "Compare the holder, parcel and extent against current records." },
      { code: "SURVEY", prompt: route?.survey ?? "Ask the competent office to check the map and any boundary or extent difference." },
      { code: "ROUTE", prompt: goalQuestion },
    ],
    next: ["Obtain current records from the competent office", "Compare holder, parcel and extent against the source", "Ask a qualified local reviewer to confirm the route"] };
}
