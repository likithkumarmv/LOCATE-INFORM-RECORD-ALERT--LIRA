import type { CaseRecord, Help, Locale, Material, Pack, Valuation } from "../contracts/model.js";
import type { PrintDocument } from "../reporting/print.js";
import { fieldLabels, genericAlternate, goalTitle, nextStep, sourceLabels, words } from "../../packs/karnataka.js";
import { caseGuidance } from "./guidance.js";
import { assertPriceWording } from "./invariants.js";
import { checklist, day, findings } from "./policy.js";

export function publicHelp(help: Help, locale: Locale, now: string) {
  const fresh = help.validUntil >= day(now) && help.checkedOn <= day(now);
  return { locality: help.locality, version: help.version, checkedOn: help.checkedOn,
    state: fresh ? "PUBLISHED" : "STALE_USE_ALTERNATE", locale, synthetic: help.synthetic, walkIn: true, phoneRequired: false,
    primary: fresh ? help.primary[locale] : genericAlternate[locale],
    alternate: fresh ? help.alternate[locale] : genericAlternate[locale],
  };
}

export function explain(material: Material, pack: Pack | undefined, locale: Locale, now: string, help: Help,
  current = checklist(material, pack, now)) {
  const text = words[locale];
  const approvedOffice = current.packVersion && (material.input.goal !== "borrow" || "lender" in current) ? pack?.officeRoutes?.[material.input.goal][locale] ?? null : null;
  const first = { messageId: "goal." + material.input.goal, locale, state: current.readiness, reason: current.questionCode,
    uncertainty: "ADVISORY", lineText: nextStep[current.questionCode][locale], sourceRefs: [] as string[],
    nextActionCode: current.questionCode, audioAssetId: null, readBack: true, redactionScope: "GENERIC_GUIDANCE" };
  const lines = [first, ...current.items.map((item, index) => {
    const label = sourceLabels[item.code.replace(/^SOURCE_/, "")]?.[locale]
      ?? fieldLabels[item.code.replace(/^REVIEW_/, "").replace(/_(MISMATCH|UNRESOLVED)$/, "")]?.[locale];
    const lineText = item.code === "UNKNOWN_HEIRS_REMAIN_UNRESOLVED" ?
      (locale === "kn" ? "ತಿಳಿಯದ ವಾರಸುದಾರರ ಬಗ್ಗೆ ಕಂದಾಯ ಕಚೇರಿಯಲ್ಲಿ ವಿಚಾರಿಸಿ." : "Ask the revenue office how to address unknown heirs.") :
      item.code === "DECLARED_RELATIONSHIP" ?
        (locale === "kn" ? "ಸಂಬಂಧದ ಬಗ್ಗೆ ನೀಡಿದ ಹೇಳಿಕೆಯನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಪರಿಶೀಲಿಸಿ." : "Check the stated relationship separately.") :
        [label, item.state === "AVAILABLE" ? undefined : text.unknown].filter(Boolean).join(". ") || nextStep[current.questionCode][locale];
    return { ...first, messageId: "check." + item.code + "." + index, state: item.state, reason: item.code,
      uncertainty: item.state === "AVAILABLE" ? "SOURCE_PRESENT" : "CHECK_REQUIRED", lineText, sourceRefs: item.sourceIds };
  })].map((line, order) => ({ ...line, order }));
  return { locale, readiness: current.readiness, checkedAt: now, lines, approvedOffice,
    assistance: { oneItemAtATime: true, repeat: true, pause: true, readBack: text.readback,
      teachBack: text.teachBack, noPhone: text.noPhone }, help: publicHelp(help, locale, now) };
}

function rupees(paise: string) {
  const value = BigInt(paise);
  const whole = (value / 100n).toLocaleString("en-IN");
  const cents = value % 100n;
  return "INR " + whole + (cents ? "." + cents.toString().padStart(2, "0") : "");
}
export function packetProjection(record: CaseRecord, pack: Pack | undefined, help: Help, now: string,
  audience: "STAFF_REVIEW" | "APPLICANT_PRINT", valuation: Valuation | undefined, synthetic: boolean) {
  const material = record.material;
  const locale = material.input.locale;
  const dictionary = words[locale];
  const guidance = checklist(material, pack, now);
  const explanation = explain(material, pack, locale, now, help, guidance);
  const action = caseGuidance(material, pack, guidance, locale, now).actions[0]!;
  const printedNextStep = { code: action.code, desk: action.desk, deskLabel: action.deskLabel, question: action.question };
  const goal = material.input.goal;
  const officeMatchesDesk = goal === "inherit" ? action.desk === "REVENUE" :
    goal === "sell" ? action.desk === "SURVEY" || action.desk === "REGISTRATION" : action.desk === "LENDER";
  const approvedOffice = officeMatchesDesk ? explanation.approvedOffice : null;
  const allowedFact = (fieldCode: string) => audience === "STAFF_REVIEW" || !["HOLDER", "RELATIONSHIP"].includes(fieldCode);
  const verifiedFacts = material.facts.filter(row => row.state === "CONFIRMED_FROM_SOURCE" && allowedFact(row.fieldCode))
    .map(row => ({ fieldCode: row.fieldCode, original: row.original, pointer: row.pointer, checkedAt: row.checkedAt, value: row.value! }));
  const sources = material.sources.filter(row => audience === "STAFF_REVIEW" || !["RELATIONSHIP", "NOTICE", "OFFICIAL_STATUS"].includes(row.kind))
    .map(row => ({ id: row.id, kind: row.kind, issuer: row.issuer, issuedOn: row.issuedOn,
      dateText: row.dateText, checkedAt: row.checkedAt, assurance: row.assurance,
      ...(audience === "STAFF_REVIEW" || row.assurance === "FIXTURE_ONLY" ? { reference: row.reference } : {}) }));
  const ids = new Set(sources.map(row => row.id));
  const safeFacts = verifiedFacts.filter(row => ids.has(row.pointer.sourceId));
  const safeFindings = findings({ ...material, facts: material.facts.filter(fact =>
    allowedFact(fact.fieldCode) && ids.has(fact.pointer.sourceId)) });
  const questions = explanation.lines.slice(1).filter(row => row.state !== "AVAILABLE" && row.state !== "DECLARED").map(row => row.lineText);
  const value = valuation?.status === "RANGE" ? [rupees(valuation.minPaise) + " – " + rupees(valuation.maxPaise),
    (locale === "kn" ? "ಮಾರಾಟ ದಾಖಲೆಗಳ ಸಂಖ್ಯೆ ಮತ್ತು ದಿನಾಂಕಗಳು" : "Completed sales and sample dates") +
      " " + valuation.count + " (" + valuation.sampledFrom + " – " + valuation.sampledTo + ")",
    (locale === "kn" ? "ಸಾಕ್ಷ್ಯದ ವಿಶ್ವಾಸ" : "Evidence confidence") + " " +
      (locale === "kn" ? valuation.confidence === "LOW" ? "ಕಡಿಮೆ" : "ಮಧ್ಯಮ" : valuation.confidence) + " · " + valuation.method +
      (valuation.cvBasisPoints === undefined ? "" : " · CV " + (valuation.cvBasisPoints / 100).toFixed(1) + "%"),
    ...(valuation.likelyBelowMarket ? [locale === "kn" ? "ಸರ್ಕಾರಿ ಮಾರ್ಗಸೂಚಿ ದರಕ್ಕೆ ಹತ್ತಿರ: ನೋಂದಾಯಿತ ಬೆಲೆಗಳು ಮಾರುಕಟ್ಟೆಗಿಂತ ಕಡಿಮೆ ಇರಬಹುದು."
      : "Close to the government guidance value: registered prices may sit below what land sells for."] : []),
    dictionary.guidance] : [dictionary.noValue, dictionary.guidance];
  assertPriceWording([dictionary.value, ...value].join(" "));
  const helpLines = [explanation.help.primary, explanation.help.alternate].map(row => [row.name, row.walkIn, row.hours].join(" — "));
  const report: PrintDocument = { locale, title: dictionary.advisory, subheading: [goalTitle[material.input.goal][locale],
    synthetic ? dictionary.synthetic : "", now].filter(Boolean).join(" · "),
    sections: [
      { heading: goalTitle[goal][locale], lines: [printedNextStep.deskLabel + " · " + printedNextStep.question,
        ...(approvedOffice ? [[approvedOffice.name, approvedOffice.walkIn, approvedOffice.hours].join(" · ")] : []), dictionary.limits,
        pack?.fee ? rupees(pack.fee.amountPaise) + " · " + pack.fee.sourceRef + " · " + pack.fee.checkedOn : dictionary.dash] },
      ...(questions.length || safeFindings.length ? [{ heading: dictionary.uncertainty, lines: [...new Set([...questions,
        ...safeFindings.map(row => [fieldLabels[row.fieldCode]?.[locale], ...row.sources.map(source => {
          const evidence = sources.find(record => record.id === source.pointer.sourceId);
          return [source.original, evidence ? (sourceLabels[evidence.kind]?.[locale] ?? evidence.issuer) : undefined, "p." + (source.pointer.pageIndex + 1)]
            .filter(Boolean).join(" / ");
        })].filter(Boolean).join(" · ")),
      ])] }] : []),
      { heading: dictionary.sources, lines: [...safeFacts.map(row => [fieldLabels[row.fieldCode]?.[locale], row.original,
        sources.find(source => source.id === row.pointer.sourceId)?.issuer, "p." + (row.pointer.pageIndex + 1), row.pointer.field].filter(Boolean).join(" · ")),
        ...sources.map(row => [sourceLabels[row.kind]?.[locale], row.issuer, row.dateText, row.checkedAt.slice(0, 10), row.reference ?? row.id].filter(Boolean).join(" · "))] },
      ...(material.input.goal === "borrow" || valuation ? [{ heading: dictionary.value, lines: value }] : []),
      { heading: dictionary.help + " / " + dictionary.alternate, lines: [...helpLines, dictionary.readback, dictionary.noPhone, dictionary.teachBack] },
    ],
    footer: ["LiRA A4 v2", pack?.version ?? "", "r" + record.revision, explanation.help.checkedOn].filter(Boolean).join(" · "),
  };
  return { kind: "ADVISORY_PACKET" as const, audience, locale, preparedAt: now, revision: record.revision, template: "lira-a4-v2",
    packVersion: pack?.version ?? null, readiness: guidance.readiness, help: explanation.help, approvedOffice, nextStep: printedNextStep,
    sources, findings: safeFindings, verifiedFacts: safeFacts,
    valuation: valuation ? { ...valuation, sourceRefs: valuation.sourceRefs.filter(id => ids.has(id)) } : null, report };
}

