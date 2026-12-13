import type { FamilyAnswers, Person, Religion, Sex } from "../contracts/model.js";
import { openQuestions, routingFor, type QuestionCode, type RouteCode } from "./openQuestions.js";

/**
 * Why a person is on the contact list. These are reasons to *contact*, never entitlements:
 * the type deliberately has no share, fraction, rank or exclusion field (V1).
 */
export type ContactBasis =
  | "CLASS_I_CHILD" | "CLASS_I_WIDOW" | "CLASS_I_MOTHER" | "CLASS_I_PREDECEASED_BRANCH" | "CLASS_I_BRANCH_WIDOW"
  | "CLASS_II_NO_CLASS_I_REACHABLE"
  | "S15_CHILD_OR_BRANCH" | "S15_HUSBAND" | "S15_PARENT_OR_HUSBAND_HEIR_REVIEW"
  | "PERSONAL_LAW_RELATIVE" | "SEX_OF_PARENT_UNKNOWN" | "DEATH_UNVERIFIED";
export interface PersonRef { personId: string; token: string; basis: ContactBasis[] }
export interface SuccessionResult { contactList: PersonRef[]; openQuestions: QuestionCode[]; routing: RouteCode[] }

/** The Hindu Succession Act 1956 governs Hindu, Buddhist, Jain and Sikh succession (s.2). */
const hsaReligions: Religion[] = ["HINDU", "BUDDHIST", "JAIN", "SIKH"];
/** Schedule Class I reaches great-grandchildren through two predeceased generations. */
const maxDepth = 3;

interface Step { person: Person; depth: number; chain: Person[] }
/** "Gone" for branch purposes unless confirmed alive: an unverified death or unknown state opens the branch too (over-inclusive). */
const gone = (person: Person) => person.alive.state !== "ALIVE";
/** Anyone without a verified death must still be tried directly (L07). */
const reachable = (person: Person) => person.alive.state !== "DEATH_VERIFIED";

/** Walks `via` edges back to the deceased; undefined for cycles or dangling references. */
function chainOf(person: Person, byId: Map<string, Person>): Person[] | undefined {
  const chain: Person[] = [person];
  const seen = new Set([person.id]);
  let cursor = person;
  while (cursor.relationToDeceased.via) {
    const next = byId.get(cursor.relationToDeceased.via);
    if (!next || seen.has(next.id)) return undefined;
    seen.add(next.id);
    chain.unshift(next);
    cursor = next;
  }
  return chain;
}

export function succession(people: Person[], deceasedSex: Sex, answers: FamilyAnswers): SuccessionResult {
  const byId = new Map(people.map(person => [person.id, person]));
  const sex = answers.deceasedSex ?? deceasedSex;
  const religion = answers.religion ?? "UNKNOWN";
  const listed = new Map<string, Set<ContactBasis>>();
  const add = (person: Person, basis: ContactBasis) => {
    if (!reachable(person)) return;
    const set = listed.get(person.id) ?? new Set<ContactBasis>();
    set.add(basis);
    if (person.alive.state === "REPORTED_DECEASED") set.add("DEATH_UNVERIFIED");
    listed.set(person.id, set);
  };
  const routing = new Set<RouteCode>(routingFor(answers, people));

  const steps: Step[] = [];
  for (const person of people) {
    const chain = chainOf(person, byId);
    if (!chain) { routing.add("LINEAGE_REVIEW"); continue; }
    steps.push({ person, depth: chain.length, chain });
  }
  // A descendant line: CHILD of D, then CHILD of that child..., every ancestor on the chain predeceased.
  const descendantLine = (step: Step) => step.chain.every(link => link.relationToDeceased.kin === "CHILD") &&
    step.chain.slice(0, -1).every(gone);
  // Spouse of a predeceased descendant: CHILD links ending with SPOUSE.
  const branchSpouse = (step: Step) => step.chain.length >= 2 && step.person.relationToDeceased.kin === "SPOUSE" &&
    step.chain.slice(0, -1).every(link => link.relationToDeceased.kin === "CHILD" && gone(link));

  const hindu = hsaReligions.includes(religion);
  const unknownReligion = religion === "UNKNOWN";
  const male = sex === "M", female = sex === "F", unknownSex = !male && !female;

  for (const step of steps) {
    const { person, depth } = step;
    if (descendantLine(step) && depth > maxDepth) routing.add("LINEAGE_REVIEW");
    const kin = person.relationToDeceased.kin;
    if (hindu || unknownReligion) {
      if (male || unknownSex) {
        if (depth === 1 && kin === "CHILD") add(person, "CLASS_I_CHILD");
        if (depth === 1 && kin === "SPOUSE") add(person, "CLASS_I_WIDOW");
        if (depth === 1 && kin === "PARENT") {
          if (person.sexReported === "F") add(person, "CLASS_I_MOTHER");
          else if (person.sexReported !== "M") add(person, "SEX_OF_PARENT_UNKNOWN");
        }
        if (depth >= 2 && depth <= maxDepth && descendantLine(step)) add(person, "CLASS_I_PREDECEASED_BRANCH");
        // The Schedule lists widows of predeceased sons (and of a predeceased son's predeceased son); unknown sex is included too.
        if (branchSpouse(step) && depth <= maxDepth && step.chain.at(-2)!.sexReported !== "F") add(person, "CLASS_I_BRANCH_WIDOW");
      }
      if (female || unknownSex) {
        if (depth >= 1 && depth <= maxDepth && descendantLine(step)) add(person, "S15_CHILD_OR_BRANCH");
        if (depth === 1 && kin === "SPOUSE") add(person, "S15_HUSBAND");
      }
    }
    // Other personal laws: list every spouse, child, descendant line, branch spouse, parent and sibling for review.
    if (!hindu && (depth === 1 || descendantLine(step) || branchSpouse(step))) add(person, "PERSONAL_LAW_RELATIVE");
  }

  // Class II (father, siblings) only matters when nobody in Class I can be reached; list them rather than conclude.
  if ((hindu || unknownReligion) && (male || unknownSex)) {
    const classI = [...listed.values()].some(basis => [...basis].some(code => code.startsWith("CLASS_I_")));
    if (!classI) {
      for (const step of steps) {
        const kin = step.person.relationToDeceased.kin;
        if (step.depth === 1 && ((kin === "PARENT" && step.person.sexReported === "M") || kin === "SIBLING")) add(step.person, "CLASS_II_NO_CLASS_I_REACHABLE");
      }
      // A brother or sister who has died leaves children who stand in the queue behind them.
      for (const step of steps) if (step.depth === 2 && step.person.relationToDeceased.kin === "CHILD" && steps.some(other => other.person.id === step.person.relationToDeceased.via && other.person.relationToDeceased.kin === "SIBLING")) add(step.person, "CLASS_II_NO_CLASS_I_REACHABLE");
      routing.add("CLASS_II_REVIEW");
    }
  }
  // s.15: with no child, branch or husband reachable, the source of the property decides between parents' and husband's heirs.
  if ((hindu || unknownReligion) && (female || unknownSex)) {
    // s.15(2): with no child, land that came from her father goes back to his heirs even if her husband is alive, so ask them too.
    const hasChild = [...listed.values()].some(basis => basis.has("S15_CHILD_OR_BRANCH"));
    if (!hasChild) {
      for (const step of steps) if (step.depth === 1 && ["PARENT", "SIBLING"].includes(step.person.relationToDeceased.kin)) add(step.person, "S15_PARENT_OR_HUSBAND_HEIR_REVIEW");
      // s.15(1)(b): with no child and no husband, her husband's heirs come next.
      if (!people.some(person => person.relationToDeceased.kin === "SPOUSE" && !person.relationToDeceased.via && person.alive.state === "ALIVE")) for (const step of steps) if (steps.some(other => other.person.id === step.person.relationToDeceased.via && other.person.relationToDeceased.kin === "SPOUSE")) add(step.person, "S15_PARENT_OR_HUSBAND_HEIR_REVIEW");
      routing.add("S15_SOURCE_OF_PROPERTY_REVIEW");
    }
  }
  if (!hindu) routing.add(religion === "MUSLIM" ? "MUSLIM_LAW_REVIEW" : unknownReligion ? "PERSONAL_LAW_UNCONFIRMED" : "INDIAN_SUCCESSION_ACT_REVIEW");
  if (people.some(person => person.minor)) routing.add("MINOR_GUARDIAN_REVIEW");

  const contactList = people.filter(person => listed.has(person.id))
    .map(person => ({ personId: person.id, token: person.displayToken, basis: [...listed.get(person.id)!].sort() }));
  return { contactList, openQuestions: openQuestions(people, sex, answers), routing: [...routing].sort() };
}

/** The nearest predeceased ancestor on a person's line, if any. */
export function branchOf(person: Person, people: Person[]): string | undefined {
  const chain = chainOf(person, new Map(people.map(row => [row.id, row])));
  return chain?.slice(0, -1).reverse().find(gone)?.id;
}
