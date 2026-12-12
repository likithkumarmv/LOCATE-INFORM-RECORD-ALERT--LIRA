/** Is this file ready to be taken to the offices and a bank's advocate? Plain rules over what staff have seen on paper. */
export const papers = ["deathCertificate", "predeceasedProof", "treeAffidavit", "heirIdsSeen", "signedRtc", "mutationHistory", "motherDeed", "sketch11E"] as const;
export const officeSteps = ["vaVerified", "form12Entered", "form21Notice", "riReport", "tahsildarOrder"] as const;
/** Declared title defects. The first five mean no price or lending figure may be shown. */
export const defects = ["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum", "tenancyBar", "unsurveyedPaiki", "needsConversion"] as const;
const blocking = new Set(["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum"]);

export type Filing = Partial<Record<typeof papers[number] | typeof officeSteps[number] | typeof defects[number], boolean>>
  & { treeAttestationNo?: string; treeMembers?: number; ecYears?: number };

export interface Item { code: string; done: boolean; office: string }
const office: Record<string, string> = {
  deathCertificate: "OFFICE_REGISTRAR", predeceasedProof: "OFFICE_REGISTRAR", treeAttestation: "OFFICE_NADAKACHERI", treeAffidavit: "OFFICE_NOTARY", heirIdsSeen: "OFFICE_FAMILY",
  signedRtc: "OFFICE_BHOOMI", mutationHistory: "OFFICE_BHOOMI", motherDeed: "OFFICE_FAMILY", encumbrance: "OFFICE_KAVERI", sketch11E: "OFFICE_MOJINI",
  vaVerified: "OFFICE_VA", form12Entered: "OFFICE_VA", form21Notice: "OFFICE_VA", riReport: "OFFICE_RI", tahsildarOrder: "OFFICE_TAHSILDAR",
};

export function checklist(filing: Filing): { papers: Item[]; office: Item[] } {
  const item = (code: string, done: boolean) => ({ code, done, office: office[code]! });
  return {
    papers: [...papers.map(code => item(code, Boolean(filing[code]))), item("treeAttestation", Boolean(filing.treeAttestationNo)), item("encumbrance", (filing.ecYears ?? 0) >= 13)],
    office: officeSteps.map(code => item(code, Boolean(filing[code]))),
  };
}

/** The office's family tree is the check on the list the applicant gave. */
export const treeMismatch = (filing: Filing, declared: number) => filing.treeMembers !== undefined && filing.treeMembers !== declared;

export function exceptions(filing: Filing, land: { ptclGrantFlag?: boolean; kharabBGuntas?: number } = {}) {
  return [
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
    "REGISTRY_PRICES_LOW", "VALUER_DECIDES", "ADVOCATE_REPORT_NEEDED",
  ];
}

/** Printed on every paper so nobody takes it for more than it is. */
export const limits = ["LIMIT_NOT_TITLE", "LIMIT_NOT_CONSENT", "LIMIT_PHONE", "LIMIT_HASH", "LIMIT_VALUER", "LIMIT_NO_CREDIT"] as const;
