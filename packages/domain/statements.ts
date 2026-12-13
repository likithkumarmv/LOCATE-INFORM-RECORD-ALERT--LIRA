import type { AnswerValue, ContactStatus, IdentityTier, Statement, StatementAnswer } from "../contracts/model.js";

/** Items read to the heir, one at a time with readback (R01, I06). RELINQUISH_WISH exists only to log a wish as no legal effect (V6). */
export const statementItems = ["ANYONE_MISSING", "ANYONE_WRONG", "RELINQUISH_WISH"] as const;
export type StatementItem = typeof statementItems[number];
/** Answers that go against the speaker's own interest (V5): held until a second private contact confirms them. */
const againstInterest: Partial<Record<StatementItem, AnswerValue[]>> = { RELINQUISH_WISH: ["YES"] };

export interface StatementDraft {
  answers: StatementAnswer[];
  channel: Statement["channel"];
  identityTier: IdentityTier;
  /** The call attempt or visit this statement comes from, and when. */
  contactRef: string; now: string;
  /** Earlier statements by the same person, oldest first. */
  history: Pick<Statement, "status" | "againstInterest" | "answers" | "channel" | "createdAt" | "id" | "contactRef">[];
}
/** Calendar day in India, so two contacts an hour apart across UTC midnight are still the same day. */
const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

export interface StatementOutcome { status: Statement["status"]; againstInterest: boolean; noLegalEffectNote: boolean; contactStatus: ContactStatus }

export const coolingDays = 14;

export function judge(draft: StatementDraft): StatementOutcome {
  const flagged = draft.answers.some(answer => againstInterest[answer.itemCode as StatementItem]?.includes(answer.value));
  // V6: a relinquishment wish is never accepted by phone (or anywhere here); it is logged as having no legal effect.
  const noLegalEffectNote = draft.answers.some(answer => answer.itemCode === "RELINQUISH_WISH" && answer.value === "YES");
  const spoken = draft.answers.some(answer => answer.mode === "SPOKEN" && !answer.spokenReview);
  // V5: confirmed only by a second, separate private contact, on an earlier day, giving the same against-interest answer.
  const confirmedBefore = draft.history.some(previous => previous.againstInterest && previous.status !== "PENDING_SPOKEN_REVIEW" &&
    previous.contactRef !== draft.contactRef && Date.parse(istDay(draft.now)) - Date.parse(istDay(previous.createdAt)) >= coolingDays * 86_400_000 &&
    previous.answers.some(old => againstInterest[old.itemCode as StatementItem]?.includes(old.value)));
  const status: Statement["status"] = spoken ? "PENDING_SPOKEN_REVIEW" : flagged && !confirmedBefore ? "PENDING_PRIVATE_CONFIRMATION" : "RECORDED";
  const values = draft.answers.filter(answer => answer.itemCode !== "RELINQUISH_WISH").map(answer => answer.value);
  const contactStatus: ContactStatus = status !== "RECORDED" ? "PENDING_PRIVATE_CONFIRMATION"
    : values.includes("DISPUTE") ? "OBJECTION_PENDING"
    : values.some(value => value === "MISSING_PERSON" || value === "WRONG") ? "HEARD_DISPUTED" : "HEARD_CONFIRMED";
  return { status, againstInterest: flagged, noLegalEffectNote, contactStatus };
}

/** Canonical bytes of a statement version: sorted keys, no storage fields, so the leaf hash is reproducible (R06, R11). */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort()
    .filter(key => (value as Record<string, unknown>)[key] !== undefined)
    .map(key => JSON.stringify(key) + ":" + canonical((value as Record<string, unknown>)[key])).join(",") + "}";
  return JSON.stringify(value);
}
