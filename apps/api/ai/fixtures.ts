import type { AgentKey } from "../../../packages/contracts/aiSchemas.js";
import { upgradeFixtures, type UpgradeAgentKey } from "../../../packages/contracts/upgradeAgents.js";
import { scriptLint } from "../../../packages/domain/scriptLint.js";

export interface AgentRequest { agentKey: AgentKey | UpgradeAgentKey; agentId: string; userId: string; sessionId: string; message: string }
export interface AgentTransport { readonly kind: "FIXTURE" | "LYZR"; chat(request: AgentRequest, signal: AbortSignal): Promise<string> }

type Obj = Record<string, unknown>;
const list = (value: unknown): Obj[] => Array.isArray(value) ? value as Obj[] : [];
const flagCode: Record<string, string> = { POSSIBLE_MISSING_HEIR: "MISSING_DAUGHTER_BRANCH", SINGLE_SOURCE_NUMBER: "SINGLE_SOURCE_NUMBER", SAME_DAY_FEMALE_CONFIRMATIONS: "SAME_DAY_CONFIRMATIONS",
  GRANT_OR_TRUST_LAND: "GRANT_OR_TRUST_LAND", LINEAGE_GAP: "LINEAGE_GAP", DEATH_CLAIM_UNVERIFIED: "DEATH_CLAIM_UNVERIFIED", GUARDIAN_CONFLICT: "GUARDIAN_CONFLICT",
  EXISTING_CHARGE: "EXISTING_CHARGE", PERSONAL_LAW_ROUTE: "PERSONAL_LAW_REVIEW" };
const actionFor: [RegExp, string][] = [[/^HEIR_NOT_STARTED|^HEIR_IN_PROGRESS/, "VISIT_IN_PERSON"], [/^HEIR_NOT_REACHED/, "SEND_LETTER"], [/^HEIR_PENDING_PRIVATE/, "WAIT_CALLBACK"],
  [/^HEIR_HEARD_DISPUTED|^HEIR_OBJECTION/, "REFER_DLSA"], [/^OPEN_QUESTION/, "ASK_OPEN_QUESTION"], [/^FLAG_OPEN/, "REFER_ADVOCATE"]];

/**
 * Deterministic stand-ins for the five Lyzr agents. They read only the redacted payload and answer in the agent's
 * schema, so tests and demos see the same flow a live agent would produce, with no network and no real data.
 */
const answers: Record<AgentKey, (input: Obj) => unknown> = {
  doc_reader_assist: input => ({
    candidates: list(input.ocrLines).flatMap(line => {
      const found = /\b\d{1,4}\/\d{1,3}[A-Z]?\b/.exec(String(line.text));
      return found ? [{ field: "PARCEL", original: found[0], lineNo: Number(line.lineNo), confidence: "LOW" }] : [];
    }),
    unreadable: list(input.ocrLines).filter(line => !String(line.text).trim()).map(line => ({ lineNo: Number(line.lineNo), reason: "EMPTY_LINE" })),
  }),
  objector: input => ({ findings: [
    ...list(input.flags).filter(flag => flagCode[String(flag.kind)]).map(flag => ({ code: flagCode[String(flag.kind)], persons: (flag.persons as string[]) ?? [],
      explanation: "A flag of this kind is open on the file.", kbRefs: [] })),
    ...list(input.persons).filter(person => person.alive === "REPORTED_DECEASED" && !list(input.persons).some(other => other.branchOf === person.token)).map(person => ({
      code: "PREDECEASED_BRANCH_UNASKED", persons: [person.token], explanation: "A reported death with no branch recorded below it.", kbRefs: ["HSA-S8-SCHEDULE"] })),
  ] }),
  referral_drafter: input => ({
    draftEn: "In the heir's own words: " + String(input.heirWords).slice(0, 900),
    draftKn: "ವಾರಸುದಾರರ ಸ್ವಂತ ಮಾತುಗಳಲ್ಲಿ: " + String(input.heirWords).slice(0, 900),
    missingInfo: input.officialNoticeDateText ? [] : ["OFFICIAL_NOTICE_DATE_TEXT"], disclaimer: "INFORMATION_NOT_LEGAL_ADVICE" }),
  staff_explainer: input => {
    const reasons = (list(input).length ? [] : (input.reasons as string[] | undefined) ?? []);
    const actions = reasons.flatMap(reason => {
      const code = actionFor.find(([pattern]) => pattern.test(reason))?.[1];
      const person = /:(H[1-9][0-9]{0,2})$/.exec(reason)?.[1];
      return code ? [{ code, persons: person ? [person] : [] }] : [];
    });
    return { summaryEn: input.state === "COMPLETE" ? "Every listed heir has heard and confirmed." : "The file is INCOMPLETE: " + reasons.length + " open reason(s).",
      summaryKn: input.state === "COMPLETE" ? "ಪಟ್ಟಿಯಲ್ಲಿರುವ ಎಲ್ಲಾ ವಾರಸುದಾರರಿಗೆ ತಿಳಿಸಲಾಗಿದೆ." : "ಕಡತ ಅಪೂರ್ಣ: " + reasons.length + " ಕಾರಣಗಳು ಬಾಕಿ.", nextActions: actions };
  },
  script_checker: input => {
    const lint = scriptLint({ channel: String(input.text).length <= 160 ? "SMS" : "IVR", intendedUse: input.intendedUse as never, text: String(input.text) });
    return { violations: lint.violations, plainerKn: "" };
  },
};

export class FixtureAgentTransport implements AgentTransport {
  readonly kind = "FIXTURE" as const;
  async chat(request: AgentRequest) { return JSON.stringify(({ ...answers, ...upgradeFixtures })[request.agentKey](JSON.parse(request.message) as Obj)); }
}
