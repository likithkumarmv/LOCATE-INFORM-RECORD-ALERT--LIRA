import type { AliveState, FamilyAnswers, Kin, Person, Sex } from "../packages/contracts/model.js";

/** Builds a fictional, token-only person. `via` names another token; omitted means related directly to the deceased. */
export function person(token: string, kin: Kin, sex: Sex, options: { via?: string; alive?: AliveState; minor?: boolean; applicant?: boolean;
  guardian?: string; ownPhone?: boolean; elderly?: boolean; label?: string } = {}): Person {
  return {
    id: "p-" + token.toLowerCase(), displayToken: token,
    relationToDeceased: { kin, ...(options.via ? { via: "p-" + options.via.toLowerCase() } : {}), label: options.label ?? kin.toLowerCase(),
      claim: "REPORTED_CLAIM", evidence: [] },
    sexReported: sex, alive: { state: options.alive ?? "ALIVE" },
    minor: options.minor ?? false, ...(options.guardian ? { guardianPersonId: "p-" + options.guardian.toLowerCase() } : {}),
    guardianConflict: false,
    isApplicant: options.applicant ?? false, protected: false, language: "kn",
    channelPlan: "LIVE_CALL_FIRST", contactStatus: "NOT_STARTED", identityTier: "NONE",
    dnc: false, flags: [], ownPhone: options.ownPhone ?? true, elderly: options.elderly ?? false, version: 1,
  };
}

export interface FamilyFixture { id: string; deceasedSex: Sex; answers: FamilyAnswers; people: Person[]; mustContact: string[]; mustNotContact: string[] }

const hindu: FamilyAnswers = { religion: "HINDU" };
const base: FamilyFixture[] = [
  { id: "sons-daughters-widow", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F"), person("H3", "SPOUSE", "F", { elderly: true }), person("H4", "PARENT", "F")],
  mustContact: ["H1", "H2", "H3", "H4"], mustNotContact: [] },
  { id: "predeceased-son-branch", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "M", { alive: "DEATH_VERIFIED" }),
    person("H3", "CHILD", "F", { via: "H2" }), person("H4", "CHILD", "M", { via: "H2" }), person("H5", "SPOUSE", "F", { via: "H2" })],
  mustContact: ["H1", "H3", "H4", "H5"], mustNotContact: ["H2"] },
  { id: "predeceased-daughter-branch", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F", { alive: "DEATH_VERIFIED" }),
    person("H3", "CHILD", "F", { via: "H2" }), person("H4", "CHILD", "M", { via: "H2" })],
  mustContact: ["H1", "H3", "H4"], mustNotContact: ["H2"] },
  { id: "two-widows-second-marriage", deceasedSex: "M", answers: hindu, people: [
    person("H1", "SPOUSE", "F", { label: "first wife" }), person("H2", "SPOUSE", "F", { label: "second wife" }),
    person("H3", "CHILD", "M", { applicant: true, label: "son, first marriage" }), person("H4", "CHILD", "F", { label: "daughter, second marriage" })],
  mustContact: ["H1", "H2", "H3", "H4"], mustNotContact: [] },
  { id: "father-is-class-ii", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "PARENT", "M"), person("H3", "SIBLING", "M")],
  mustContact: ["H1"], mustNotContact: ["H2", "H3"] },
  { id: "no-class-i-falls-to-class-ii", deceasedSex: "M", answers: hindu, people: [
    person("H1", "PARENT", "M", { applicant: true }), person("H2", "SIBLING", "F"), person("H3", "SIBLING", "M")],
  mustContact: ["H1", "H2", "H3"], mustNotContact: [] },
  { id: "great-grandchildren", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { alive: "DEATH_VERIFIED" }), person("H2", "CHILD", "F", { via: "H1", alive: "DEATH_VERIFIED" }),
    person("H3", "CHILD", "M", { via: "H2" }), person("H4", "CHILD", "F", { via: "H2" }), person("H5", "CHILD", "F", { applicant: true })],
  mustContact: ["H3", "H4", "H5"], mustNotContact: ["H1", "H2"] },
  { id: "female-deceased-s15", deceasedSex: "F", answers: { ...hindu, acquisition: "INHERITED_FROM_PARENT" }, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F"), person("H3", "SPOUSE", "M")],
  mustContact: ["H1", "H2", "H3"], mustNotContact: [] },
  { id: "female-deceased-no-issue", deceasedSex: "F", answers: hindu, people: [
    person("H1", "PARENT", "F", { applicant: true }), person("H2", "PARENT", "M")],
  mustContact: ["H1", "H2"], mustNotContact: [] },
  { id: "muslim-family", deceasedSex: "M", answers: { religion: "MUSLIM", muslimSchool: "HANAFI" }, people: [
    person("H1", "SPOUSE", "F"), person("H2", "CHILD", "M", { applicant: true }), person("H3", "CHILD", "F"),
    person("H4", "PARENT", "M"), person("H5", "SIBLING", "M")],
  mustContact: ["H1", "H2", "H3", "H4", "H5"], mustNotContact: [] },
  { id: "minor-applicant-guardian", deceasedSex: "M", answers: hindu, people: [
    person("H1", "SPOUSE", "F", { applicant: true }), person("H2", "CHILD", "F", { minor: true, guardian: "H1" })],
  mustContact: ["H1", "H2"], mustNotContact: [] },
  { id: "married-out-daughter", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F", { label: "married daughter, lives in Pune", ownPhone: false })],
  mustContact: ["H1", "H2"], mustNotContact: [] },
  { id: "death-only-reported", deceasedSex: "M", answers: hindu, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "CHILD", "F", { alive: "REPORTED_DECEASED" }), person("H3", "CHILD", "M", { via: "H2" })],
  mustContact: ["H1", "H2", "H3"], mustNotContact: [] },
  { id: "unknown-religion-unknown-sex", deceasedSex: "UNKNOWN", answers: {}, people: [
    person("H1", "CHILD", "M", { applicant: true }), person("H2", "SPOUSE", "UNKNOWN"), person("H3", "PARENT", "F"), person("H4", "SIBLING", "F")],
  mustContact: ["H1", "H2", "H3", "H4"], mustNotContact: [] },
  { id: "christian-family", deceasedSex: "M", answers: { religion: "CHRISTIAN" }, people: [
    person("H1", "SPOUSE", "F", { applicant: true }), person("H2", "CHILD", "M"), person("H3", "CHILD", "F", { alive: "DEATH_VERIFIED" }), person("H4", "CHILD", "M", { via: "H3" })],
  mustContact: ["H1", "H2", "H4"], mustNotContact: ["H3"] },
];

/** 30 fixtures: the 15 shapes above, plus a variant of each with an extra living daughter the applicant did not mention. */
export const familyFixtures: FamilyFixture[] = [
  ...base,
  ...base.map(family => ({
    ...family, id: family.id + "-plus-daughter",
    people: [...family.people, person("H9", "CHILD", "F", { label: "daughter living elsewhere", ownPhone: false })],
    // A living child closes the Class II and s.15 parent routes, so those relatives drop off the contact list.
    ...(["no-class-i-falls-to-class-ii", "female-deceased-no-issue"].includes(family.id)
      ? { mustContact: ["H9"], mustNotContact: family.mustContact }
      : { mustContact: [...family.mustContact, "H9"], mustNotContact: family.mustNotContact }),
  })),
];
