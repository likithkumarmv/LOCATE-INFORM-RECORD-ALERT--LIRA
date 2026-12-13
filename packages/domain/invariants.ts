import type { ContactStatus, Person } from "../contracts/model.js";

/** V19: printed on every exported page. */
export const exportFooter = "Not a title certificate. Not legal notice. Information, not legal advice.";

/** V3: any heir in one of these states makes the file INCOMPLETE. */
export const blockingStatuses: ContactStatus[] = ["NOT_STARTED", "IN_PROGRESS", "NOT_REACHED_NOT_INFORMED", "PENDING_PRIVATE_CONFIRMATION",
  "HEARD_DISPUTED", "HEARD_NOT_CONFIRMED", "OBJECTION_PENDING"];
/** Stopping calls must never erase what was already said: an objection or a pending answer stays on the file. */
export const statusAfterOptOut = (person: { heardAt?: string; contactStatus: ContactStatus }): ContactStatus =>
  person.heardAt && blockingStatuses.includes(person.contactStatus) ? person.contactStatus : "DECLINED_CONTACT";

export const unreached = (person: Pick<Person, "heardAt" | "contactStatus">) => !person.heardAt || blockingStatuses.includes(person.contactStatus);

/** V13: price outputs never use these words. */
export const bannedPriceWords = /\b(valuation|valuer|valuers|market value)\b/i;
export function assertPriceWording(text: string) {
  if (bannedPriceWords.test(text)) throw new Error("V13: banned price wording");
  return text;
}

/** V15: closing a missing-heir flag, marking an heir not reached, or accepting an identity check needs two different people. */
export const twoPersonKinds = ["NOT_REACHED", "CLOSE_FLAG", "ACCEPT_IDENTITY"] as const;
export type TwoPersonKind = typeof twoPersonKinds[number];
export const secondHumanOk = (proposedBy: string, decidedBy: string) => proposedBy !== decidedBy;

/** V14: the gate in front of any price range. A dispute wins over an unreached heir. */
export function priceGate(people: Pick<Person, "id" | "heardAt" | "contactStatus">[], listed: Set<string>): "HEIR_UNREACHED" | "DISPUTE_OPEN" | undefined {
  if (people.some(person => person.contactStatus === "HEARD_DISPUTED" || person.contactStatus === "OBJECTION_PENDING")) return "DISPUTE_OPEN";
  if (people.some(person => listed.has(person.id) && unreached(person))) return "HEIR_UNREACHED";
  return undefined;
}
