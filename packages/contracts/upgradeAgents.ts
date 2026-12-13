import { Type as T, type TSchema } from "@sinclair/typebox";

/** The six upgrade agents, their answer shapes (checked by the server) and deterministic practice stand-ins. */
export const upgradeAgentKeys = ["doc_crosschecker", "gap_audit", "voice_triage", "bank_objector", "price_narrator", "resolution_guide", "case_planner", "missing_heir"] as const;
export type UpgradeAgentKey = typeof upgradeAgentKeys[number];

const lit = <const Z extends readonly string[]>(values: Z) => T.Union(values.map(value => T.Literal(value))) as unknown as TSchema & { static: Z[number] };
const text = (max = 700) => T.String({ maxLength: max });
const closed = <P extends Record<string, TSchema>>(props: P) => T.Object(props, { additionalProperties: false });
const many = <S extends TSchema>(item: S, max = 20) => T.Array(item, { maxItems: max });
const severity = lit(["BLOCKER", "WARNING"] as const);
export const disclaimerText = "Not a title certificate. Not legal notice. Information, not legal advice.";

export const upgradeOutputs = {
  doc_crosschecker: closed({
    missingMemberAlerts: many(closed({ unmatchedToken: text(20), sourceDocId: text(20), severity, reasonEn: text(300), reasonKn: text(300) })),
    rtcRedFlags: many(closed({ column: lit(["COL_2", "COL_3", "COL_9", "COL_10", "COL_11", "COL_12"] as const), flagCode: text(60), severity, explanationEn: text(300), explanationKn: text(300) })),
    forgeryRiskSignals: many(closed({ docId: text(20), signalCode: text(60), recommendedAction: T.Literal("ESCALATE_CENTRAL_REVIEWER") })),
    confidence: T.Number({ minimum: 0, maximum: 1 }) }),
  gap_audit: closed({
    potentialOmittedBranches: many(closed({ branchCode: text(60), statutoryBasis: text(200), questionForDeskEn: text(300), questionForDeskKn: text(300), requiresAdvocate: T.Boolean() })),
    missingDocumentSuggestions: many(closed({ docType: text(60), whyNeededEn: text(300), whyNeededKn: text(300) })),
    advocateReferralTriggers: many(text(120)), kbCitations: many(text(120), 10) }),
  voice_triage: closed({
    suggestedDisposition: lit(["POSSIBLE_CONFIRM", "POSSIBLE_MISSING_HEIR", "POSSIBLE_DISPUTE", "REQUESTS_HUMAN_CALLBACK", "UNCLEAR_AUDIO", "DURESS_SUSPECTED"] as const),
    coercionAlert: T.Boolean(), waiverLanguageDetected: T.Boolean(), evidenceQuotes: many(text(200), 8), englishTranslation: text(900), reviewerGuidanceEn: text(500), reviewerGuidanceKn: text(500) }),
  bank_objector: closed({
    vaoAudit: closed({ predictedOutcome: lit(["LIKELY_ACCEPTABLE", "HIGH_REJECTION_RISK", "FRAUD_HOLD"] as const),
      findings: many(closed({ code: text(80), severity, detailEn: text(400), detailKn: text(400), fixStepEn: text(300), fixStepKn: text(300) })) }),
    bankAdvocateAudit: closed({ collateralReadiness: lit(["READY", "CONDITIONAL", "REJECTED"] as const), missingBankDocs: many(text(120)),
      findings: many(closed({ code: text(80), severity, detailEn: text(400), detailKn: text(400) })) }),
    antiFraudSignals: many(text(120)), kbCitations: many(text(120), 10) }),
  price_narrator: closed({ farmerSummaryEn: text(900), farmerSummaryKn: text(900), bankerSummaryEn: text(900),
    unlockRoadmapSteps: many(closed({ order: T.Integer({ minimum: 1, maximum: 20 }), haircutRemoved: text(80), actionEn: text(300), actionKn: text(300), portalOrOffice: text(80) })),
    conservativeCautionNoteEn: text(400), conservativeCautionNoteKn: text(400) }),
  resolution_guide: closed({ statusHeadlineEn: text(200), statusHeadlineKn: text(200), heirBroadcastSummaryEn: text(600), heirBroadcastSummaryKn: text(600),
    nextStepsForDesk: many(closed({ en: text(300), kn: text(300) })),
    resolutionPathway: lit(["CONSENSUS_FILING", "FAIR_BUYOUT_RELEASE_DEED", "KSLSA_MEDIATION_REFERRAL", "DLSA_LEGAL_AID_ESCALATION", "AC_SEC_136_2_APPEAL_PREP"] as const),
    referralBriefEn: text(900), referralBriefKn: text(900), disclaimer: T.Literal(disclaimerText) }),
  case_planner: closed({
    headlineEn: text(200), headlineKn: text(200),
    orderedSteps: many(closed({ code: text(40), whyEn: text(300), whyKn: text(300) }), 12),
    consult: many(lit(["gap_audit", "bank_objector", "resolution_guide", "doc_crosschecker"] as const), 2) }),
  missing_heir: closed({
    mentions: many(closed({ quote: text(300), relation: lit(["CHILD", "SPOUSE", "PARENT", "SIBLING", "GRANDCHILD", "OTHER"] as const), sex: lit(["M", "F", "UNKNOWN"] as const), alive: lit(["ALIVE", "DEAD", "UNKNOWN"] as const) }), 15) }),
} as const satisfies Record<UpgradeAgentKey, TSchema>;

type Obj = Record<string, unknown>;
const list = (value: unknown): Obj[] => Array.isArray(value) ? value as Obj[] : [];

/** Practice answers, built only from what the server sent, so the screens work with no network and no credits. */
export const upgradeFixtures: Record<UpgradeAgentKey, (input: Obj) => unknown> = {
  // A stand-in cannot read language, so it claims nothing; the word rules on the server still run.
  missing_heir: () => ({ mentions: [] }),
  case_planner: input => {
    const allowed = (input.allowedSteps as string[] | undefined) ?? [];
    return { headlineEn: "The next lawful steps for this file.", headlineKn: "ಈ ಕಡತದ ಮುಂದಿನ ಕಾನೂನುಬದ್ಧ ಹಂತಗಳು.",
      orderedSteps: allowed.map(code => ({ code, whyEn: "Required by the fixed rules on this file.", whyKn: "ಈ ಕಡತದ ನಿಗದಿತ ನಿಯಮಗಳ ಪ್ರಕಾರ ಅಗತ್ಯ." })),
      consult: [allowed.includes("STEP_REACH_HEIRS") ? "gap_audit" : "bank_objector", "bank_objector", "gap_audit"].filter(key => !((input.alreadyAsked as string[] | undefined) ?? []).includes(key)).slice(0, 1) };
  },
  doc_crosschecker: input => {
    const documents = list(input.ocrDocuments);
    const flags = documents.flatMap(doc => list(doc.flags).map(row => ({ doc: String(doc.docId), code: String(row.code), severity: row.severity === "BLOCKER" ? "BLOCKER" : "WARNING" })));
    const column: Record<string, string> = { KHARAB_B_PRESENT: "COL_2", GRANT_LAND: "COL_10", COURT_STAY: "COL_11", OPEN_LIABILITY: "COL_11", CULTIVATOR_MISMATCH: "COL_12" };
    return {
      missingMemberAlerts: flags.filter(row => row.code === "MEMBER_NOT_DECLARED").map((row, index) => ({ unmatchedToken: "UNMATCHED_" + (index + 1), sourceDocId: row.doc, severity: "BLOCKER",
        reasonEn: "A person on this record is not in the declared family.", reasonKn: "ಈ ದಾಖಲೆಯಲ್ಲಿರುವ ವ್ಯಕ್ತಿ ಘೋಷಿತ ಕುಟುಂಬದಲ್ಲಿಲ್ಲ." })),
      rtcRedFlags: flags.filter(row => column[row.code]).map(row => ({ column: column[row.code], flagCode: row.code, severity: row.severity,
        explanationEn: "Check this column on the printed record.", explanationKn: "ಮುದ್ರಿತ ದಾಖಲೆಯಲ್ಲಿ ಈ ಕಾಲಂ ಪರಿಶೀಲಿಸಿ." })),
      forgeryRiskSignals: [], confidence: documents.length ? 0.6 : 0.2 };
  },
  gap_audit: input => ({
    potentialOmittedBranches: [{ branchCode: "DAUGHTERS_AND_PREDECEASED_BRANCHES", statutoryBasis: String(input.personalLaw ?? "UNCERTAIN"),
      questionForDeskEn: "Ask whether every daughter and every branch of a child who has died is on the list.", questionForDeskKn: "ಕುಟುಂಬದ ಪಟ್ಟಿಯಲ್ಲಿ ಹೆಣ್ಣುಮಕ್ಕಳು ಮತ್ತು ಮೃತ ಮಕ್ಕಳ ಶಾಖೆಗಳು ಇವೆಯೇ ಎಂದು ಕೇಳಿ.", requiresAdvocate: input.personalLaw !== "HINDU_HSA_2005" }],
    missingDocumentSuggestions: [{ docType: "VAMSHAVRUKSHA", whyNeededEn: "A family tree from the village office supports the declared list.", whyNeededKn: "ಗ್ರಾಮ ಕಚೇರಿಯ ವಂಶವೃಕ್ಷ ಘೋಷಿತ ಪಟ್ಟಿಗೆ ಆಧಾರವಾಗುತ್ತದೆ." }],
    advocateReferralTriggers: input.claimedOralPartition ? ["ORAL_PARTITION_CLAIMED"] : [], kbCitations: ["02_hindu_succession_2005_vineeta_sharma.md"] }),
  voice_triage: input => {
    const said = String(input.sttTranscript ?? "");
    const pressure = /scared|afraid|forced|ಭಯ|ಒತ್ತಡ/i.test(said);
    return { suggestedDisposition: pressure ? "DURESS_SUSPECTED" : /missing|ಬಿಟ್ಟು/i.test(said) ? "POSSIBLE_MISSING_HEIR" : /object|dispute|ಆಕ್ಷೇಪ/i.test(said) ? "POSSIBLE_DISPUTE" : "UNCLEAR_AUDIO",
      coercionAlert: pressure, waiverLanguageDetected: /give up|ಬಿಟ್ಟುಕೊಡ/i.test(said), evidenceQuotes: said ? [said.slice(0, 180)] : [], englishTranslation: said.slice(0, 800),
      reviewerGuidanceEn: "Advisory only. Listen again and speak to the heir privately.", reviewerGuidanceKn: "ಇದು ಸಲಹೆ ಮಾತ್ರ. ಮತ್ತೆ ಕೇಳಿ, ವಾರಸುದಾರರೊಂದಿಗೆ ಖಾಸಗಿಯಾಗಿ ಮಾತನಾಡಿ." };
  },
  bank_objector: input => {
    const reasons = (input.reasons as string[] | undefined) ?? [];
    const findings = reasons.slice(0, 12).map(code => ({ code: code.slice(0, 80), severity: "BLOCKER", detailEn: "This open item would stop acceptance.", detailKn: "ಈ ಬಾಕಿ ವಿಷಯ ಸ್ವೀಕಾರವನ್ನು ತಡೆಯುತ್ತದೆ." }));
    return { vaoAudit: { predictedOutcome: reasons.length ? "HIGH_REJECTION_RISK" : "LIKELY_ACCEPTABLE",
        findings: findings.map(row => ({ ...row, fixStepEn: "Clear it on the case screen.", fixStepKn: "ಪ್ರಕರಣ ಪರದೆಯಲ್ಲಿ ಸರಿಪಡಿಸಿ." })) },
      bankAdvocateAudit: { collateralReadiness: reasons.length ? "REJECTED" : "CONDITIONAL", missingBankDocs: ["Fresh signed RTC", "Encumbrance certificate"], findings },
      antiFraudSignals: reasons.filter(code => code.includes("SAME_DAY")), kbCitations: ["06_karnataka_bank_collateral_kcc_kacomp_lap.md"] };
  },
  price_narrator: input => {
    const blocked = input.hardBlock === true;
    const steps = Object.keys((input.haircuts as Obj | undefined) ?? {}).map((name, index) => ({ order: index + 1, haircutRemoved: name, actionEn: "Clear this defect with the named office.", actionKn: "ಸಂಬಂಧಿತ ಕಚೇರಿಯಲ್ಲಿ ಈ ದೋಷ ಸರಿಪಡಿಸಿ.", portalOrOffice: "Bhoomi" }));
    return { farmerSummaryEn: blocked ? "All price and lending figures are blocked because an heir has objected." : "The figures on this screen are a cautious reading, not a promise from any bank.",
      farmerSummaryKn: blocked ? "ವಾರಸುದಾರರ ಆಕ್ಷೇಪಣೆಯಿಂದ ಎಲ್ಲಾ ಬೆಲೆ ಮತ್ತು ಸಾಲದ ಅಂಕಿಗಳನ್ನು ತಡೆಯಲಾಗಿದೆ." : "ಈ ಅಂಕಿಗಳು ಎಚ್ಚರಿಕೆಯ ಅಂದಾಜು, ಬ್ಯಾಂಕಿನ ಭರವಸೆಯಲ್ಲ.",
      bankerSummaryEn: blocked ? "Not collateral-ready." : "See the itemised defects and confidence score.", unlockRoadmapSteps: blocked ? [] : steps,
      conservativeCautionNoteEn: "Not an appraisal and not advice.", conservativeCautionNoteKn: "ಇದು ತಜ್ಞರ ಅಂದಾಜೂ ಅಲ್ಲ, ಸಲಹೆಯೂ ಅಲ್ಲ." };
  },
  resolution_guide: input => {
    const complete = input.readiness === "COMPLETE", eligible = input.mediationEligible === true;
    return { statusHeadlineEn: complete ? "The file is complete." : "The file is not complete yet.", statusHeadlineKn: complete ? "ಕಡತ ಪೂರ್ಣವಾಗಿದೆ." : "ಕಡತ ಇನ್ನೂ ಪೂರ್ಣವಾಗಿಲ್ಲ.",
      heirBroadcastSummaryEn: "A family land file has been reviewed. You can ask for free legal aid.", heirBroadcastSummaryKn: "ಕುಟುಂಬದ ಜಮೀನು ಕಡತ ಪರಿಶೀಲಿಸಲಾಗಿದೆ. ಉಚಿತ ಕಾನೂನು ನೆರವು ಕೇಳಬಹುದು.",
      nextStepsForDesk: [{ en: "Clear the open reasons on the case.", kn: "ಪ್ರಕರಣದ ಬಾಕಿ ಕಾರಣಗಳನ್ನು ಸರಿಪಡಿಸಿ." }],
      resolutionPathway: complete ? "CONSENSUS_FILING" : eligible ? "KSLSA_MEDIATION_REFERRAL" : "DLSA_LEGAL_AID_ESCALATION",
      referralBriefEn: eligible ? "Referral for consented mediation. No recording." : "Referral to DLSA free legal aid.", referralBriefKn: eligible ? "ಒಪ್ಪಿಗೆಯ ಮಧ್ಯಸ್ಥಿಕೆಗೆ ಶಿಫಾರಸು. ರೆಕಾರ್ಡಿಂಗ್ ಇಲ್ಲ." : "ಡಿಎಲ್‌ಎಸ್‌ಎ ಉಚಿತ ಕಾನೂನು ನೆರವಿಗೆ ಶಿಫಾರಸು.",
      disclaimer: disclaimerText };
  },
};

/** The planner chooses wording and order, never the law: only steps the rules allowed, and a stop (freeze, objection, defect) stays first. */
export function offPlan(output: unknown, input: unknown) {
  const allowed = (input as { allowedSteps?: string[] }).allowedSteps ?? [];
  const given = (output as { orderedSteps: { code: string }[] }).orderedSteps.map(step => step.code);
  const stops = allowed.filter(code => ["STEP_LEGAL_AID", "STEP_MEDIATE", "STEP_CLEAR_DEFECT"].includes(code));
  // It may reorder and explain; it may not drop a step or add one.
  return given.length !== allowed.length || new Set(given).size !== given.length || given.some(code => !allowed.includes(code)) || allowed.some(code => !given.includes(code)) || stops.some((code, index) => given[index] !== code);
}

/** The narrator may only repeat figures it was given, and none at all when the file is blocked. */
export function inventedFigures(answer: string, input: unknown) {
  if ((input as { hardBlock?: boolean }).hardBlock) return /₹\s*\d|\bRs\.?\s*\d|\d{4,}/.test(answer);
  const known = new Set(JSON.stringify(input).match(/\d{4,}/g) ?? []);
  const years = ["1954", "1956", "1964", "1974", "1978", "2005", "2023", "2024", "2025", "2026"];
  return (answer.replace(/(\d),(?=\d)/g, "$1").match(/\d{4,}/g) ?? []).some(value => !years.includes(value) && !known.has(value));
}
