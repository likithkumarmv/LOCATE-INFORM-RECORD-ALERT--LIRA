import type { FamilyAnswers, Person, Sex } from "../contracts/model.js";

/** Fixed statutory reference dates. They decide which question to ask, never a deadline or an entitlement. */
export const statuteDates = { hsaCommencement: "1956-06-17", karnatakaAmendment: "1994-07-30", hsaAmendment2005: "2005-09-09" } as const;

export const questionCodes = ["RELIGION_OR_PERSONAL_LAW", "SEX_OF_DECEASED", "ACQUISITION_TYPE", "PRIOR_PARTITION", "DEATH_DATE", "WILL",
  "REMARRIAGE_OR_ADOPTION", "MUSLIM_SCHOOL", "MUSLIM_FARMLAND_RULE"] as const;
type BaseQuestion = typeof questionCodes[number];
/** Per-daughter questions carry the person id: "DAUGHTER_ALIVE_ON_2005_09_09:<personId>". */
export type QuestionCode = BaseQuestion | `DAUGHTER_ALIVE_ON_2005_09_09:${string}` | `DAUGHTER_MARRIED_BEFORE_1994_07_30:${string}`;
export type RouteCode =
  | "LINEAGE_REVIEW" | "CLASS_II_REVIEW" | "S15_SOURCE_OF_PROPERTY_REVIEW" | "MUSLIM_LAW_REVIEW" | "INDIAN_SUCCESSION_ACT_REVIEW"
  | "PERSONAL_LAW_UNCONFIRMED" | "MINOR_GUARDIAN_REVIEW" | "PARTITION_DOCUMENT_REVIEW" | "ORAL_PARTITION_REVIEW" | "WILL_REVIEW"
  | "PRE_1956_LAW_REVIEW" | "COPARCENARY_REVIEW" | "REMARRIAGE_ADOPTION_REVIEW";

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const answered = (value: unknown) => value !== undefined && value !== "UNKNOWN";

export function openQuestions(people: Person[], deceasedSex: Sex, answers: FamilyAnswers): QuestionCode[] {
  const open: QuestionCode[] = [];
  if (!answered(answers.religion)) open.push("RELIGION_OR_PERSONAL_LAW");
  if (!answered(answers.deceasedSex) && deceasedSex !== "F" && deceasedSex !== "M") open.push("SEX_OF_DECEASED");
  if (!answered(answers.acquisition)) open.push("ACQUISITION_TYPE");
  if (!answered(answers.priorPartition)) open.push("PRIOR_PARTITION");
  if (!answers.deathDate || !isoDate.test(answers.deathDate)) open.push("DEATH_DATE");
  if (!answered(answers.will)) open.push("WILL");
  if (!answered(answers.remarriageOrAdoption)) open.push("REMARRIAGE_OR_ADOPTION");
  if (answers.religion === "MUSLIM") {
    if (!answered(answers.muslimSchool)) open.push("MUSLIM_SCHOOL");
    open.push("MUSLIM_FARMLAND_RULE");
  }
  // Daughters' coparcenary questions matter only for Hindu-law ancestral property with a death before 9 Sep 2005, or when either is unknown.
  const hinduOrUnknown = !answers.religion || ["HINDU", "BUDDHIST", "JAIN", "SIKH", "UNKNOWN"].includes(answers.religion);
  const datesMatter = !answers.deathDate || answers.deathDate < statuteDates.hsaAmendment2005;
  if (hinduOrUnknown && datesMatter && answers.acquisition !== "SELF_ACQUIRED") {
    for (const person of people) {
      const daughter = person.relationToDeceased.kin === "CHILD" && !person.relationToDeceased.via && person.sexReported !== "M";
      if (!daughter) continue;
      const known = answers.daughters?.[person.id];
      if (!answered(known?.aliveOn20050909)) open.push(`DAUGHTER_ALIVE_ON_2005_09_09:${person.id}`);
      if (!answered(known?.marriedBefore19940730)) open.push(`DAUGHTER_MARRIED_BEFORE_1994_07_30:${person.id}`);
    }
  }
  return open;
}

export function routingFor(answers: FamilyAnswers, people: Person[]): RouteCode[] {
  const routes: RouteCode[] = [];
  if (answers.priorPartition === "REGISTERED" || answers.priorPartition === "DECREED") routes.push("PARTITION_DOCUMENT_REVIEW");
  if (answers.priorPartition === "ORAL") routes.push("ORAL_PARTITION_REVIEW");
  if (answers.will === "YES") routes.push("WILL_REVIEW");
  if (answers.deathDate && isoDate.test(answers.deathDate) && answers.deathDate < statuteDates.hsaCommencement) routes.push("PRE_1956_LAW_REVIEW");
  if (answers.acquisition === "ANCESTRAL" && (!answers.deathDate || answers.deathDate < statuteDates.hsaAmendment2005)) routes.push("COPARCENARY_REVIEW");
  if (answers.remarriageOrAdoption === "YES") routes.push("REMARRIAGE_ADOPTION_REVIEW");
  if (people.some(person => person.guardianConflict)) routes.push("MINOR_GUARDIAN_REVIEW");
  return routes;
}
