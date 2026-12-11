import assert from "node:assert/strict";
import { test } from "node:test";
import { familyFixtures, person } from "../fixtures/families.js";
import { deathClaim } from "../packages/domain/deathClaim.js";
import { siblingCompare } from "../packages/domain/siblingCompare.js";
import { judge } from "../packages/domain/statements.js";
import { succession } from "../packages/domain/succession.js";

const tokens = (result: ReturnType<typeof succession>) => result.contactList.map(row => row.token);

test("T40/V1 over-inclusive contact list across 30 families, never a share or an exclusion", () => {
  for (const family of familyFixtures) {
    const result = succession(family.people, family.deceasedSex, family.answers);
    const listed = tokens(result);
    for (const token of family.mustContact) assert(listed.includes(token), family.id + " must list " + token + " got " + listed.join(","));
    for (const token of family.mustNotContact) assert(!listed.includes(token), family.id + " must not list " + token);
    assert.doesNotMatch(JSON.stringify(result), /share|fraction|portion|exclud|entitle|percent/i, family.id);
    assert.deepEqual(Object.keys(result).sort(), ["contactList", "openQuestions", "routing"]);
  }
  // The father is Class II under the Schedule: listed only once no Class I relative can be reached.
  const father = familyFixtures.find(family => family.id === "father-is-class-ii")!;
  assert.deepEqual(tokens(succession(father.people, "M", father.answers)), ["H1"]);
  const predeceasedDaughter = familyFixtures.find(family => family.id === "predeceased-daughter-branch")!;
  const branch = succession(predeceasedDaughter.people, "M", predeceasedDaughter.answers).contactList.find(row => row.token === "H3")!;
  assert.deepEqual(branch.basis, ["CLASS_I_PREDECEASED_BRANCH"]);
});

test("T41 routing and open questions: personal law, s.15, minors, partition, coparcenary dates", () => {
  const muslim = familyFixtures.find(family => family.id === "muslim-family")!;
  const m = succession(muslim.people, "M", muslim.answers);
  assert(m.routing.includes("MUSLIM_LAW_REVIEW"));
  assert(m.openQuestions.includes("MUSLIM_FARMLAND_RULE"));
  const noIssue = familyFixtures.find(family => family.id === "female-deceased-no-issue")!;
  assert(succession(noIssue.people, "F", noIssue.answers).routing.includes("S15_SOURCE_OF_PROPERTY_REVIEW"));
  const minor = familyFixtures.find(family => family.id === "minor-applicant-guardian")!;
  assert(succession(minor.people, "M", minor.answers).routing.includes("MINOR_GUARDIAN_REVIEW"));
  const unknown = familyFixtures.find(family => family.id === "unknown-religion-unknown-sex")!;
  const u = succession(unknown.people, "UNKNOWN", unknown.answers);
  assert(u.routing.includes("PERSONAL_LAW_UNCONFIRMED"));
  assert(u.openQuestions.includes("RELIGION_OR_PERSONAL_LAW") && u.openQuestions.includes("SEX_OF_DECEASED"));
  const people = [person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F")];
  const old = succession(people, "M", { religion: "HINDU", acquisition: "ANCESTRAL", deathDate: "2001-03-04", priorPartition: "ORAL", will: "YES" });
  assert.deepEqual(old.routing, ["COPARCENARY_REVIEW", "ORAL_PARTITION_REVIEW", "WILL_REVIEW"]);
  assert(old.openQuestions.includes("DAUGHTER_ALIVE_ON_2005_09_09:p-h2"));
  assert(old.openQuestions.includes("DAUGHTER_MARRIED_BEFORE_1994_07_30:p-h2"));
  const recent = succession(people, "M", { religion: "HINDU", acquisition: "SELF_ACQUIRED", deathDate: "2024-01-01", priorPartition: "NONE", will: "NO", remarriageOrAdoption: "NO" });
  assert.deepEqual(recent.openQuestions, []);
  assert(succession(people, "M", { religion: "HINDU", deathDate: "1950-01-01" }).routing.includes("PRE_1956_LAW_REVIEW"));
});

test("T42 unprimed sibling list raises a possible missing heir and never removes anyone", () => {
  const people = [person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F")];
  people[1]!.siblingList = { labels: ["Ravi", "Lakshmi  "], recordedAt: "2026-12-09T10:00:00.000Z", recordedBy: "operator" };
  const findings = siblingCompare(people, ["Ravi", "Asha"]);
  assert.deepEqual(findings.map(row => row.reason).sort(), ["HEIR_LISTS_MORE_SIBLINGS", "HEIR_LISTS_UNKNOWN_NAME"]);
  assert(findings.every(row => row.kind === "POSSIBLE_MISSING_HEIR"));
  assert.deepEqual(siblingCompare(people, ["Ravi", "Asha"], 5).at(-1), { kind: "POSSIBLE_MISSING_HEIR", reason: "DOCUMENT_COUNT_HIGHER", persons: [], detail: 3 });
  people[1]!.siblingList = { labels: ["ravi"], recordedAt: "2026-12-09T10:00:00.000Z", recordedBy: "operator" };
  assert.deepEqual(siblingCompare(people, ["Ravi", "Asha"]), []);
});

test("T52 a reported death stays unverified until certificate and own number, spouse and children are tried", () => {
  const people = [person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F", { alive: "REPORTED_DECEASED" }), person("H3", "CHILD", "M")];
  const partial = deathClaim(people[1]!, people, { certificateVerified: true, triedOwnNumber: true, triedSpouse: false, triedChildren: true });
  assert.equal(partial.state, "REPORTED_DECEASED");
  assert.deepEqual(partial.missing, ["SPOUSE"]);
  assert.deepEqual(partial.alertPersons, ["p-h1", "p-h3"]);
  assert.equal(deathClaim(people[1]!, people, { certificateVerified: true, triedOwnNumber: true, triedSpouse: true, triedChildren: true }).state, "DEATH_VERIFIED");
  // While unverified, the person stays on the contact list.
  assert(tokens(succession(people, "M", { religion: "HINDU" })).includes("H2"));
});

test("T43/V5 an against-interest answer needs a second, separate private contact on an earlier day", () => {
  const answers = [{ itemCode: "RELINQUISH_WISH", mode: "IN_PERSON" as const, value: "YES" as const }];
  const first = { id: "p-v1", status: "PENDING_PRIVATE_CONFIRMATION" as const, againstInterest: true, answers, channel: "IN_PERSON" as const,
    createdAt: "2026-12-09T05:00:00.000Z", contactRef: "visit-1" };
  const draft = (contactRef: string, now: string) => ({ answers, channel: "IN_PERSON" as const, identityTier: "NONE" as const, contactRef, now, history: [first] });
  assert.equal(judge({ ...draft("visit-1", "2026-12-09T05:00:00.000Z"), history: [] }).status, "PENDING_PRIVATE_CONFIRMATION");
  assert.equal(judge(draft("visit-1", "2026-12-11T05:00:00.000Z")).status, "PENDING_PRIVATE_CONFIRMATION", "same contact");
  assert.equal(judge(draft("visit-2", "2026-12-09T09:00:00.000Z")).status, "PENDING_PRIVATE_CONFIRMATION", "same day, double submission");
  const later = judge(draft("visit-2", "2026-12-10T05:00:00.000Z"));
  assert.equal(later.status, "RECORDED");
  assert.equal(later.noLegalEffectNote, true, "V6: a relinquishment wish never has legal effect");
});
