import type { Flag, Freeze, Person } from "../contracts/model.js";
import { unreached } from "./invariants.js";

export interface ReadinessInput {
  /** An official family tree with the same number of people as the list. */
  listProven?: boolean;
  people: Person[];
  rules?: { contactList: { personId: string }[]; openQuestions: string[]; routing: string[] };
  flags: Flag[];
  freezes: Freeze[];
  /** When each person's latest heard-confirmed statement was recorded, for the same-day gate. */
  confirmedAt: Record<string, string>;
}
export interface Readiness { state: "COMPLETE" | "INCOMPLETE"; reasons: string[] }

const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

/** A review applies to this specific set of statements, not a later confirmation on the same or another day. */
export function sameDayPatterns(people: Person[], confirmedAt: Record<string, string>) {
  const women = new Set(people.filter(person => person.sexReported === "F" && person.contactStatus === "HEARD_CONFIRMED").map(person => person.id));
  const days = new Map<string, [string, string][]>();
  for (const [personId, at] of Object.entries(confirmedAt)) {
    if (!women.has(personId) || !Number.isFinite(Date.parse(at))) continue;
    const day = istDay(at);
    const entries = days.get(day) ?? [];
    entries.push([personId, at]);
    days.set(day, entries);
  }
  return [...days.entries()].filter(([, entries]) => entries.length >= 2).map(([day, entries]) => {
    entries.sort(([a], [b]) => a.localeCompare(b));
    return { key: JSON.stringify([day, entries]), persons: entries.map(([id]) => id) };
  });
}

/**
 * V3: COMPLETE only when every listed heir has heard and confirmed, no flag, question, specialist route,
 * guardian conflict or freeze is open. Reasons use tokens only, never names or numbers.
 */
export function readiness(input: ReadinessInput): Readiness {
  const reasons: string[] = [];
  if (!input.rules) return { state: "INCOMPLETE", reasons: ["RULES_NOT_RUN"] };
  if (!input.rules.contactList.length) reasons.push("NO_CONTACTS_LISTED");
  const byId = new Map(input.people.map(person => [person.id, person]));
  for (const { personId } of input.rules.contactList) {
    const person = byId.get(personId);
    if (!person) { reasons.push("PERSON_MISSING"); continue; }
    if (unreached(person)) reasons.push("HEIR_" + person.contactStatus + ":" + person.displayToken);
    if (person.contactStatus === "DECLINED_CONTACT" && !person.heardAt) reasons.push("HEIR_DECLINED_UNHEARD:" + person.displayToken);
    // Whoever holds the phone can press a key, so a confirmation counts only with an accepted identity proof.
    if (person.contactStatus === "HEARD_CONFIRMED" && (!person.identityTier || person.identityTier === "NONE")) reasons.push("IDENTITY_NOT_PROVEN:" + person.displayToken);
    if (person.minor && person.guardianConflict) reasons.push("GUARDIAN_CONFLICT:" + person.displayToken);
  }
  const listed = input.rules.contactList.map(row => byId.get(row.personId));
  if (listed.length && listed.every(person => person?.isApplicant) && !input.listProven) reasons.push("ONLY_APPLICANTS_WORD");
  // The silent key is a plea for help: nothing may read as complete while it is open, even after an earlier yes.
  for (const person of input.people) if (person.duressAt) reasons.push("HEIR_PENDING_PRIVATE_CONFIRMATION:" + person.displayToken);
  for (const flag of input.flags) if (!flag.closedBy) reasons.push("FLAG_OPEN:" + flag.kind);
  for (const code of input.rules.openQuestions) reasons.push("OPEN_QUESTION:" + code);
  // L14: any specialist route (personal law, will, partition, coparcenary...) needs that review first.
  for (const code of input.rules.routing) reasons.push("ROUTING_REVIEW:" + code);
  if (input.freezes.some(freeze => !freeze.liftedAt)) reasons.push("FROZEN");
  // T49: several women confirming on the same day can mean they were gathered and pressed; hold for review.
  const patterns = sameDayPatterns(input.people, input.confirmedAt);
  if (patterns.some(pattern => !input.flags.some(flag => flag.kind === "SAME_DAY_FEMALE_CONFIRMATIONS" && flag.closedBy && flag.sameDayKey === pattern.key))) {
    reasons.push("SAME_DAY_FEMALE_CONFIRMATIONS");
  }
  return { state: reasons.length ? "INCOMPLETE" : "COMPLETE", reasons: [...new Set(reasons)] };
}
