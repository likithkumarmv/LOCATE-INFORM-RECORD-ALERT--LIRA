import type { Field, Goal, Locale, Material, Pack, SourceKind, ValuationReason } from "../contracts/model.js";
import { fieldLabels, sourceLabels } from "../../packs/karnataka.js";
import { type checklist, findings, sourceCurrent } from "./policy.js";

const desks = {
  REVENUE: { en: "Revenue office", kn: "ಕಂದಾಯ ಕಚೇರಿ" },
  REGISTRATION: { en: "Registration office", kn: "ನೋಂದಣಿ ಕಚೇರಿ" },
  SURVEY: { en: "Survey office", kn: "ಸರ್ವೇ ಕಚೇರಿ" },
  LENDER: { en: "Lender", kn: "ಸಾಲದಾತರು" },
} as const;
type Desk = keyof typeof desks;
const goalDesk: Record<Goal, Desk> = { inherit: "REVENUE", sell: "REGISTRATION", borrow: "LENDER" };
const sourceDesk: Partial<Record<SourceKind, Desk>> = { DEED: "REGISTRATION", ENCUMBRANCE: "REGISTRATION", SKETCH: "SURVEY" };

const questions = {
  en: {
    inherit: "Which current records do I need to start an inheritance enquiry?",
    sell: "Which deed, encumbrance and survey records should I bring for a sale enquiry?",
    borrow: "Which documents does your current land-backed loan checklist require for an enquiry?",
    heirs: "How can I check for other possible heirs, and which records should I bring?",
    relationship: "Which records can I bring to check my stated relationship to the recorded holder?",
    source: "Where can I obtain a current copy of this record?",
    review: "Can you show me where this field is recorded on the current record of rights?",
    compare: "Can you compare these entries and tell me which record or field I should get checked?",
    unresolved: "Can you check this entry against the original and tell me how to obtain a clearer record?",
  },
  kn: {
    inherit: "ವಾರಸುದಾರಿಕೆ ವಿಚಾರಣೆ ಆರಂಭಿಸಲು ಈಗ ಯಾವ ದಾಖಲೆಗಳು ಬೇಕು?",
    sell: "ಮಾರಾಟದ ವಿಚಾರಣೆಗೆ ಯಾವ ಕ್ರಯಪತ್ರ, ಋಣಭಾರ ಮತ್ತು ಸರ್ವೇ ದಾಖಲೆಗಳನ್ನು ತರಬೇಕು?",
    borrow: "ಜಮೀನನ್ನು ಅಡಮಾನವಾಗಿಟ್ಟು ಸಾಲ ಪಡೆಯುವ ಬಗ್ಗೆ ವಿಚಾರಿಸಲು ನಿಮ್ಮ ಈಗಿನ ಪಟ್ಟಿಯ ಪ್ರಕಾರ ಯಾವ ದಾಖಲೆಗಳು ಬೇಕು?",
    heirs: "ಇತರ ವಾರಸುದಾರರು ಇರಬಹುದೇ ಎಂದು ಹೇಗೆ ಪರಿಶೀಲಿಸಬೇಕು ಮತ್ತು ಯಾವ ದಾಖಲೆಗಳನ್ನು ತರಬೇಕು?",
    relationship: "ದಾಖಲೆಯಲ್ಲಿರುವ ಹಕ್ಕುದಾರರೊಂದಿಗೆ ನಾನು ಹೇಳಿರುವ ಸಂಬಂಧವನ್ನು ಪರಿಶೀಲಿಸಲು ಯಾವ ದಾಖಲೆಗಳನ್ನು ತರಬಹುದು?",
    source: "ಈ ದಾಖಲೆಯ ಇತ್ತೀಚಿನ ಪ್ರತಿಯನ್ನು ಎಲ್ಲಿ ಪಡೆಯಬಹುದು?",
    review: "ಈ ಅಂಶವನ್ನು ಈಗಿನ ಪಹಣಿಯಲ್ಲಿ ಎಲ್ಲಿ ದಾಖಲಿಸಿದ್ದಾರೆ ಎಂದು ತೋರಿಸಬಹುದೇ?",
    compare: "ಈ ನಮೂದುಗಳನ್ನು ಹೋಲಿಸಿ, ಯಾವ ದಾಖಲೆ ಅಥವಾ ಅಂಶವನ್ನು ಪರಿಶೀಲಿಸಬೇಕು ಎಂದು ತಿಳಿಸಬಹುದೇ?",
    unresolved: "ಈ ನಮೂದನ್ನು ಮೂಲ ದಾಖಲೆಯೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ, ಹೆಚ್ಚು ಸ್ಪಷ್ಟವಾದ ಪ್ರತಿಯನ್ನು ಹೇಗೆ ಪಡೆಯಬಹುದು ಎಂದು ತಿಳಿಸಬಹುದೇ?",
  },
} as const;

const reasons = {
  en: {
    pack: "Current local requirements could not be confirmed from this case's pack.",
    missing: "The case is missing this record.",
    stale: "The case copy needs a freshness check.",
    review: "This field needs source review against a current record of rights.",
    compare: "The reviewed entries disagree.",
    unresolved: "The entry could not be resolved from the reviewed source.",
    heirs: "Other possible heirs remain unresolved.",
    relationship: "The applicant declared this relationship. It still needs supporting evidence.",
    ready: "The case can be taken to the desk for an enquiry.",
    lender: "A current checklist for the lender and product is unavailable for this case.",
  },
  kn: {
    pack: "ಈ ಪ್ರಕರಣದ ಮಾರ್ಗದರ್ಶನದಿಂದ ಈಗಿನ ಸ್ಥಳೀಯ ಅವಶ್ಯಕತೆಗಳನ್ನು ಖಚಿತಪಡಿಸಲು ಸಾಧ್ಯವಾಗಿಲ್ಲ.",
    missing: "ಈ ದಾಖಲೆ ಪ್ರಕರಣದಲ್ಲಿ ಇಲ್ಲ.",
    stale: "ಈ ದಾಖಲೆಯ ಪ್ರತಿ ಇನ್ನೂ ಚಾಲ್ತಿಯಲ್ಲಿದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಬೇಕು.",
    review: "ಈ ಅಂಶವನ್ನು ಈಗಿನ ಪಹಣಿಯೊಂದಿಗೆ ಪರಿಶೀಲಿಸಬೇಕು.",
    compare: "ಪರಿಶೀಲಿಸಿದ ನಮೂದುಗಳಲ್ಲಿ ವ್ಯತ್ಯಾಸವಿದೆ.",
    unresolved: "ಪರಿಶೀಲಿಸಿದ ಮೂಲದಿಂದ ಈ ನಮೂದನ್ನು ಖಚಿತಪಡಿಸಲು ಆಗಲಿಲ್ಲ.",
    heirs: "ಇತರ ವಾರಸುದಾರರು ಇರಬಹುದೇ ಎಂಬುದು ಇನ್ನೂ ತಿಳಿದಿಲ್ಲ.",
    relationship: "ಅರ್ಜಿದಾರರು ಈ ಸಂಬಂಧವನ್ನು ತಿಳಿಸಿದ್ದಾರೆ. ಅದನ್ನು ಬೆಂಬಲಿಸುವ ದಾಖಲೆ ಇನ್ನೂ ಬೇಕಾಗಿದೆ.",
    ready: "ಈ ಪ್ರಕರಣವನ್ನು ವಿಚಾರಣೆಗಾಗಿ ಕಚೇರಿಗೆ ತೆಗೆದುಕೊಂಡು ಹೋಗಬಹುದು.",
    lender: "ಈ ಪ್ರಕರಣಕ್ಕೆ ಸಾಲದಾತರ ಮತ್ತು ಸಾಲದ ಯೋಜನೆಯ ಈಗಿನ ದಾಖಲೆಗಳ ಪಟ್ಟಿ ಲಭ್ಯವಿಲ್ಲ.",
  },
} as const;

export function caseGuidance(material: Material, pack: Pack | undefined, plan: ReturnType<typeof checklist>, locale: Locale, now: string) {
  const goal = material.input.goal;
  const ask = questions[locale];
  const reason = reasons[locale];
  const active = plan.packVersion ? pack : undefined;
  const evidence = (ids: string[]) => material.sources.filter(source => ids.includes(source.id)).map(source => ({
    id: source.id, kind: source.kind, issuer: source.issuer, issuedOn: source.issuedOn, checkedAt: source.checkedAt,
    freshness: !active ? "UNKNOWN" : sourceCurrent(source, active, now) ? "CURRENT" : "STALE",
  }));
  const action = (code: string, state: string, desk: Desk, question: string, reasonText: string, sourceIds: string[] = [],
    sourceKind: SourceKind | null = null, field: Field | null = null, readings: ReturnType<typeof findings>[number]["sources"] = []) => ({
    code, state, desk, deskLabel: desks[desk][locale], question, reasonText, sourceKind, field,
    itemLabel: field ? fieldLabels[field]?.[locale] ?? null : sourceKind ? sourceLabels[sourceKind]?.[locale] ?? null : null,
    evidence: evidence(sourceIds), readings,
  });

  const actions = active ? findings(material).map(row => {
    const mismatch = row.reason.endsWith("_MISMATCH");
    const sourceIds = row.sources.map(source => source.pointer.sourceId);
    const kinds = [...new Set(material.sources.filter(source => sourceIds.includes(source.id)).map(source => source.kind))];
    const sourceKind = kinds.length === 1 ? kinds[0]! : null;
    const desk = mismatch || row.fieldCode === "BOUNDARY" ? "SURVEY" : sourceKind ? sourceDesk[sourceKind] ?? "REVENUE" : "REVENUE";
    return action(row.reason, mismatch ? "CONFLICT" : "UNRESOLVED", desk,
      mismatch ? ask.compare : ask.unresolved, mismatch ? reason.compare : reason.unresolved, sourceIds, sourceKind, row.fieldCode, row.sources);
  }) : [];

  for (const item of plan.items) {
    const { code, state, sourceIds } = item;
    if (code.startsWith("SOURCE_") && (state === "MISSING" || state === "STALE")) {
      const kind = code.slice(7) as SourceKind;
      actions.push(action(code, state, sourceDesk[kind] ?? "REVENUE", ask.source,
        state === "STALE" ? reason.stale : reason.missing, sourceIds, kind));
    } else if (code === "REVIEW_PARCEL" || code === "REVIEW_EXTENT") {
      // The missing or stale RTC action already covers why it cannot be reviewed.
      if (plan.items.some(item => item.code === "SOURCE_RTC" && item.state !== "AVAILABLE")) continue;
      const ids = [...sourceIds, ...material.sources.filter(source => source.kind === "RTC").map(source => source.id)];
      actions.push(action(code, state, "REVENUE", ask.review, reason.review, ids, "RTC", code === "REVIEW_PARCEL" ? "PARCEL" : "EXTENT"));
    } else if (code === "PACK_UNAVAILABLE") {
      actions.push(action(code, state, goalDesk[goal], ask[goal], reason.pack));
    } else if (code === "UNKNOWN_HEIRS_REMAIN_UNRESOLVED") {
      actions.push(action(code, state, "REVENUE", ask.heirs, reason.heirs));
    } else if (code === "DECLARED_RELATIONSHIP") {
      actions.push(action(code, state, "REVENUE", ask.relationship, reason.relationship, sourceIds, "RELATIONSHIP", "RELATIONSHIP"));
    } else if (code === "ASK_LENDER_FOR_CURRENT_CHECKLIST") {
      actions.push(action(code, state, "LENDER", ask.borrow, reason.lender));
    }
  }
  if (!actions.length) actions.push(action(plan.questionCode, plan.readiness, goalDesk[goal], ask[goal], reason.ready));

  const inheritance = goal === "inherit" && active ? {
    recordedHolders: material.facts.filter(fact => fact.fieldCode === "HOLDER" && fact.state === "CONFIRMED_FROM_SOURCE")
      .map(({ original, pointer, state, checkedAt }) => ({ original, pointer, state, checkedAt })),
    declaredRelationships: material.facts.filter(fact => fact.fieldCode === "RELATIONSHIP" && fact.state === "DECLARED_ONLY")
      .map(({ original, pointer, state, checkedAt }) => ({ original, pointer, state, checkedAt })),
  } : null;
  return { locale, actions, inheritance };
}

const valuationReasons: Record<ValuationReason, Record<Locale, string>> = {
  THIN_SAMPLE: { en: "There are too few independent comparable sales to estimate a range.", kn: "ಶ್ರೇಣಿಯನ್ನು ಅಂದಾಜಿಸಲು ಸಾಕಷ್ಟು ಸ್ವತಂತ್ರ ಹೋಲಿಕೆ ಮಾರಾಟಗಳು ಇಲ್ಲ." },
  DISPERSION: { en: "The comparable sale rates vary too widely to estimate a range.", kn: "ಹೋಲಿಕೆ ಮಾರಾಟದ ದರಗಳಲ್ಲಿ ಅಂದಾಜು ನೀಡಲು ಸಾಧ್ಯವಾಗದಷ್ಟು ವ್ಯತ್ಯಾಸವಿದೆ." },
  INVALID_EVIDENCE: { en: "Too few of the reviewed sales met the evidence requirements.", kn: "ಪರಿಶೀಲಿಸಿದ ಮಾರಾಟಗಳಲ್ಲಿ ಸಾಕಷ್ಟು ದಾಖಲೆಗಳು ಅವಶ್ಯಕತೆಗಳನ್ನು ಪೂರೈಸಲಿಲ್ಲ." },
  SUBJECT_CONFLICT: { en: "The property records disagree.", kn: "ಜಮೀನಿನ ದಾಖಲೆಗಳಲ್ಲಿ ವ್ಯತ್ಯಾಸವಿದೆ." },
  SUBJECT_UNRESOLVED: { en: "The case needs a reviewed parcel number and area.", kn: "ಪ್ರಕರಣಕ್ಕೆ ಪರಿಶೀಲಿಸಿದ ಸರ್ವೇ ಸಂಖ್ಯೆ ಮತ್ತು ವಿಸ್ತೀರ್ಣ ಬೇಕು." },
  PACK_UNAVAILABLE: { en: "Current local requirements could not be confirmed.", kn: "ಈಗಿನ ಸ್ಥಳೀಯ ಅವಶ್ಯಕತೆಗಳನ್ನು ಖಚಿತಪಡಿಸಲು ಆಗಲಿಲ್ಲ." },
  HEIR_UNREACHED: { en: "No price range is given until every heir has been reached.", kn: "ಎಲ್ಲಾ ವಾರಸುದಾರರನ್ನು ಸಂಪರ್ಕಿಸುವವರೆಗೆ ಬೆಲೆ ಶ್ರೇಣಿ ನೀಡುವುದಿಲ್ಲ." },
  DISPUTE_OPEN: { en: "No price range is given while a dispute is open.", kn: "ವಿವಾದ ಬಾಕಿ ಇರುವಾಗ ಬೆಲೆ ಶ್ರೇಣಿ ನೀಡುವುದಿಲ್ಲ." },
  NUMERIC_PAUSED: { en: "Numeric price ranges are paused.", kn: "ಸಂಖ್ಯಾತ್ಮಕ ಮೌಲ್ಯ ಅಂದಾಜನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಲ್ಲಿಸಲಾಗಿದೆ." },
  LIVE_NUMERIC_GATE: { en: "This case requires a qualified appraisal for a numeric value.", kn: "ಈ ಪ್ರಕರಣದಲ್ಲಿ ಮೌಲ್ಯವನ್ನು ತಿಳಿಯಲು ಅರ್ಹ ಮೌಲ್ಯಮಾಪಕರ ಪರಿಶೀಲನೆ ಬೇಕು." },
};

export function valuationAdvice(reason: ValuationReason, locale: Locale) {
  const checkRecords = reason === "SUBJECT_CONFLICT" || reason === "SUBJECT_UNRESOLVED";
  const ask = questions[locale];
  const appraisal = locale === "en" ? "Which documents and completed sale records should I bring for a qualified appraisal?"
    : "ಅರ್ಹ ಮೌಲ್ಯಮಾಪನಕ್ಕಾಗಿ ಯಾವ ದಾಖಲೆಗಳು ಮತ್ತು ಪೂರ್ಣಗೊಂಡ ಮಾರಾಟದ ದಾಖಲೆಗಳನ್ನು ತರಬೇಕು?";
  return { reasonText: valuationReasons[reason][locale],
    question: reason === "PACK_UNAVAILABLE" ? ask.borrow : checkRecords ? ask.compare : appraisal };
}
