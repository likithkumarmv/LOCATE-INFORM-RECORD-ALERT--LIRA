import type { Person } from "../contracts/model.js";

/** Normalises a sibling label for comparison only; the original text is never rewritten. */
export const normalizeLabel = (label: string) => label.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-IN");

export interface SiblingFinding { kind: "POSSIBLE_MISSING_HEIR"; reason: "HEIR_LISTS_MORE_SIBLINGS" | "HEIR_LISTS_UNKNOWN_NAME" | "DOCUMENT_COUNT_HIGHER"; persons: string[]; detail: number }

/**
 * L05/L06: compares each heir's *unprimed* sibling list (given before seeing the applicant's list) with the
 * applicant's listed children and any document headcount (ration card etc.). Only raises flags; never removes anyone.
 * `applicantChildren` are the labels the applicant gave for the deceased's children.
 */
export function siblingCompare(people: Person[], applicantChildren: string[], documentChildCount?: number): SiblingFinding[] {
  const findings: SiblingFinding[] = [];
  const known = new Set(applicantChildren.map(normalizeLabel));
  const childrenListed = people.filter(person => person.relationToDeceased.kin === "CHILD" && !person.relationToDeceased.via).length;
  const applicantCount = Math.max(known.size, childrenListed);
  for (const person of people) {
    if (!person.siblingList || person.relationToDeceased.kin !== "CHILD" || person.relationToDeceased.via) continue;
    const theirs = new Set(person.siblingList.labels.map(normalizeLabel));
    // Their siblings plus themselves is their view of how many children the deceased had.
    const theirCount = theirs.size + 1;
    if (theirCount > applicantCount) findings.push({ kind: "POSSIBLE_MISSING_HEIR", reason: "HEIR_LISTS_MORE_SIBLINGS", persons: [person.id], detail: theirCount - applicantCount });
    const unknown = [...theirs].filter(label => !known.has(label));
    if (known.size && unknown.length) findings.push({ kind: "POSSIBLE_MISSING_HEIR", reason: "HEIR_LISTS_UNKNOWN_NAME", persons: [person.id], detail: unknown.length });
  }
  if (documentChildCount !== undefined && documentChildCount > applicantCount) {
    findings.push({ kind: "POSSIBLE_MISSING_HEIR", reason: "DOCUMENT_COUNT_HIGHER", persons: [], detail: documentChildCount - applicantCount });
  }
  return findings;
}
