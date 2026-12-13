/** Is this file ready to be taken to the offices and a bank's advocate? Plain rules over what staff have seen on paper. */
export const papers = ["deathCertificate", "predeceasedProof", "treeAffidavit", "heirIdsSeen", "signedRtc", "mutationHistory", "motherDeed", "sketch11E", "cersaiSearch", "chargeChecked", "courtSearch", "actualUseSeen", "akarbandTippan", "registrable", "ptclPermission", "minorCourtOrder"] as const;
export const officeSteps = ["vaVerified", "form12Entered", "form21Notice", "riReport", "tahsildarOrder"] as const;
/** Declared title defects. The first five mean no price or lending figure may be shown. */
export const defects = ["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum", "tenancyBar", "unsurveyedPaiki", "needsConversion", "boundaryDispute"] as const;
const blocking = new Set(["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum", "boundaryDispute"]);

export type Filing = Partial<Record<typeof papers[number] | typeof officeSteps[number] | typeof defects[number], boolean>>
  & { treeAttestationNo?: string; treeMembers?: number; ecYears?: number; form21Date?: string; orderDate?: string; earlierSketches?: number; bankReply?: "BANK_ACCEPTED" | "BANK_ASKED_MORE" | "BANK_REFUSED"; bankNote?: string };

export interface Item { code: string; done: boolean; office: string }
const office: Record<string, string> = {
  deathCertificate: "OFFICE_REGISTRAR", predeceasedProof: "OFFICE_REGISTRAR", treeAttestation: "OFFICE_NADAKACHERI", treeAffidavit: "OFFICE_NOTARY", heirIdsSeen: "OFFICE_FAMILY",
  signedRtc: "OFFICE_BHOOMI", mutationHistory: "OFFICE_BHOOMI", motherDeed: "OFFICE_FAMILY", encumbrance: "OFFICE_KAVERI", sketch11E: "OFFICE_MOJINI",
  cersaiSearch: "OFFICE_CERSAI", chargeChecked: "OFFICE_BHOOMI", courtSearch: "OFFICE_COURTS", actualUseSeen: "OFFICE_FIELD", akarbandTippan: "OFFICE_MOJINI", registrable: "OFFICE_PANCHAYAT", ptclPermission: "OFFICE_DC", minorCourtOrder: "OFFICE_COURTS",
  vaVerified: "OFFICE_VA", form12Entered: "OFFICE_VA", form21Notice: "OFFICE_VA", riReport: "OFFICE_RI", tahsildarOrder: "OFFICE_TAHSILDAR",
};

export function checklist(filing: Filing): { papers: Item[]; office: Item[] } {
  const item = (code: string, done: boolean) => ({ code, done, office: office[code]! });
  return {
    papers: [...papers.map(code => item(code, Boolean(filing[code]))), item("treeAttestation", Boolean(filing.treeAttestationNo)), item("encumbrance", (filing.ecYears ?? 0) >= 30)],
    office: officeSteps.map(code => item(code, Boolean(filing[code]))),
  };
}

/** Days gone by since a date staff read on a paper. It never states a last date: the office or an advocate confirms that. */
export const daysSince = (date: string | undefined, now: string) => date && !Number.isNaN(Date.parse(date)) ? Math.max(0, Math.floor((Date.parse(now) - Date.parse(date)) / 86_400_000)) : null;

/** The case planner: fixed rules pick the order, so no model can talk a case past a block. */
export function nextSteps(input: { frozen: boolean; disputed: boolean; blocked: boolean; reasons: string[]; papersMissing: number; priceWaiting: boolean; loanInr?: number }) {
  return [
    ...(input.frozen ? ["STEP_LEGAL_AID"] : []),
    ...(input.disputed ? ["STEP_MEDIATE"] : []),
    ...(input.blocked ? ["STEP_CLEAR_DEFECT"] : []),
    ...(input.reasons.some(reason => reason.startsWith("RULES_") || reason === "NO_CONTACTS_LISTED") ? ["STEP_RUN_RULES"] : []),
    ...(input.reasons.some(reason => /^HEIR_/.test(reason)) ? ["STEP_REACH_HEIRS"] : []),
    ...(input.reasons.some(reason => reason.startsWith("IDENTITY_NOT_PROVEN")) ? ["STEP_PROVE_IDENTITY"] : []),
    ...(input.papersMissing ? ["STEP_COLLECT_PAPERS"] : []),
    ...(input.priceWaiting ? ["STEP_SECOND_RATE"] : []),
    ...(input.loanInr !== undefined && input.loanInr <= 200_000 && !input.frozen && !input.disputed ? ["STEP_SMALL_LOAN"] : []),
    ...(!input.frozen && !input.disputed && !input.blocked && !input.reasons.length && !input.papersMissing ? ["STEP_OFFICE"] : []),
  ];
}

/** The office's family tree is the check on the list the applicant gave. */
export const treeMismatch = (filing: Filing, declared: number) => filing.treeMembers !== undefined && filing.treeMembers !== declared;

export interface LandFacts { ptclGrantFlag?: boolean; kharabAGuntas?: number; kharabBGuntas?: number; legalGuntas?: number; district?: string; village?: boolean; minor?: boolean; forged?: boolean; karnataka?: boolean }
/** Coastal districts have a 3 gunta conversion floor, the rest of the state 5. */
const coastal = ["udupi", "uttarakannada", "dakshinakannada"];
export const conversionFloor = (district?: string) => coastal.includes((district ?? "").toLowerCase().replace(/[^a-z]/g, "")) ? 3 : 5;
export function exceptions(filing: Filing, land: LandFacts = {}) {
  return [
    ...(land.forged ? [{ code: "forgerySuspected", blocks: true }] : []),
    // Granted land without the recorded permission, and a child's share without a court order, stop every figure.
    ...(land.ptclGrantFlag && !filing.ptclPermission ? [{ code: "ptclNoPermission", blocks: true }] : []),
    ...(land.minor && !filing.minorCourtOrder ? [{ code: "minorNoOrder", blocks: true }] : []),
    ...(land.karnataka !== false && land.legalGuntas !== undefined && land.legalGuntas > 0 && land.legalGuntas <= conversionFloor(land.district) ? [{ code: "smallPlotConversion", blocks: false }] : []),
    ...((land.kharabAGuntas ?? 0) + (land.kharabBGuntas ?? 0) > 0 && !filing.akarbandTippan ? [{ code: "kharabUnverified", blocks: false }] : []),
    ...((filing.earlierSketches ?? 0) >= 1 ? [{ code: "repeatSplit", blocks: false }] : []),
    ...(land.karnataka !== false && land.village && !filing.registrable ? [{ code: "registrableUnchecked", blocks: false }] : []),
    ...defects.filter(code => filing[code]).map(code => ({ code: code as string, blocks: blocking.has(code) })),
    ...(land.ptclGrantFlag ? [{ code: "ptclGrant", blocks: false }] : []),
    ...((land.kharabBGuntas ?? 0) > 0 ? [{ code: "bKharab", blocks: false }] : []),
  ];
}

/** How sure the desk is of who answered. A phone call never proves identity. */
export function assurance(status: string | undefined, visitConfirmed: boolean) {
  if (status !== "HEARD_CONFIRMED" && status !== "HEARD_DISPUTED" && status !== "OBJECTION_PENDING") return "NOT_HEARD" as const;
  return visitConfirmed ? "VISIT_TWO_STAFF" as const : "PHONE_ONLY" as const;
}

/** Only the slab given in the research: rural sales above Rs 45 lakh. Below it the duty is lower and must be read on Kaveri. */
export const transferCost = (valueInr: number) => valueInr > 4_500_000 ? { percent: 7.65, inr: Math.round(valueInr * 0.0765) } : null;

export function priceWarnings(input: { agricultural: boolean; loanInr?: number }) {
  return [
    ...(input.loanInr !== undefined && input.loanInr <= 200_000 ? ["NO_COLLATERAL_NEEDED"] : []),
    ...(input.agricultural ? ["SARFAESI_BAR"] : ["CERSAI_NEEDED"]),
    ...(input.agricultural ? ["SARFAESI_ACTUAL_USE"] : []), "NO_SALE_DEED_FOR_LOAN", "REGISTRY_PRICES_LOW", "VALUER_DECIDES", "ADVOCATE_REPORT_NEEDED",
  ];
}

/** Printed on every paper so nobody takes it for more than it is. */
export const limits = ["LIMIT_NOT_TITLE", "LIMIT_NOT_CONSENT", "LIMIT_PHONE", "LIMIT_HASH", "LIMIT_VALUER", "LIMIT_NO_CREDIT"] as const;
