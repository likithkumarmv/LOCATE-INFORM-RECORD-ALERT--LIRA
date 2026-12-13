import { block, conflict, hidden } from "../../packages/contracts/errors.js";
import type { CaseRecord, Family, FamilyAnswers, Flag, Person, Pointer, Role, Sex } from "../../packages/contracts/model.js";
import { deathClaim, type DeathEvidence } from "../../packages/domain/deathClaim.js";
import { siblingCompare } from "../../packages/domain/siblingCompare.js";
import { branchOf, succession } from "../../packages/domain/succession.js";
import type { Reader } from "../../packages/firebase/store.js";
import { maskDuress, projectProtected, seesProtected } from "../../packages/domain/protected.js";
import { casePath, caseRoles, Core, orgPath, type Context, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";

type IntakePerson = Pick<Person, "minor" | "isApplicant" | "language" | "ownPhone" | "elderly"> & {
  token: string; kin: Person["relationToDeceased"]["kin"]; via?: string; sex: Sex; alive: Person["alive"]["state"]; label: string; guardian?: string };
export interface FamilyIntake { deceasedSex: Sex; applicantChildLabels?: string[]; people: IntakePerson[] }
type StoredFamily = Family & { id: "current"; applicantChildLabels: string[] };
type StoredRules = ReturnType<typeof succession> & { id: "current"; revision: number; checkedAt: string };

const readers: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"];
const operatorWrite = { roles: ["OPERATOR" as const], match: true, open: true };
const familyPath = (org: string, id: string) => casePath(org, id) + "/heirs/family";
const rulesPath = (org: string, id: string) => casePath(org, id) + "/heirs/rules";
const personsPath = (org: string, id: string) => casePath(org, id) + "/persons";

export const personView = (row: Person) => ({
  id: row.id, displayToken: row.displayToken,
  relation: { kin: row.relationToDeceased.kin, ...(row.relationToDeceased.via ? { via: row.relationToDeceased.via } : {}),
    label: row.relationToDeceased.label, claim: row.relationToDeceased.claim },
  ...(row.branchOf ? { branchOf: row.branchOf } : {}),
  sexReported: row.sexReported, alive: row.alive.state, minor: row.minor, isApplicant: row.isApplicant, protected: row.protected,
  language: row.language, channelPlan: row.channelPlan, contactStatus: row.contactStatus, identityTier: row.identityTier,
  ...(row.heardAt ? { heardAt: row.heardAt } : {}), dnc: row.dnc, flags: row.flags, version: row.version,
});

/** A death typed by one person never takes anyone off the contact list; only the two-person death claim can. */
const reported = (alive: Person["alive"]["state"]) => alive === "DEATH_VERIFIED" ? "REPORTED_DECEASED" as const : alive;

/** M1: family graph intake, open questions, the over-inclusive contact list, sibling lists and death claims. */
export class Heirs {
  constructor(readonly core: Core) {}

  /** Every heir write also bumps the case version, so If-Match on the case stays the single concurrency check. */
  private touch(ctx: Context, stage?: CaseRecord["stage"]) {
    const record = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now, ...(stage ? { stage } : {}) };
    ctx.tx.put(casePath(ctx.org, record.id), record);
    return record;
  }
  private persons(reader: Reader, org: string, id: string) {
    return reader.list<Person>(personsPath(org, id), { order: "displayToken", limit: 41 });
  }

  async intake(scope: Scope, request: WriteInput, input: FamilyIntake) {
    return this.core.write(scope, request, { ...operatorWrite, case: scope.id }, async ctx => {
      if (await ctx.tx.get(familyPath(ctx.org, scope.id))) throw conflict("FAMILY_EXISTS");
      const tokens = new Set(input.people.map(row => row.token));
      const invalid = tokens.size !== input.people.length || input.people.filter(row => row.isApplicant).length > 1 ||
        input.people.some(row => (row.via && !tokens.has(row.via)) || (row.guardian && !tokens.has(row.guardian)) || row.via === row.token);
      if (invalid) throw block("FAMILY_GRAPH_INVALID");
      const ids = new Map(input.people.map(row => [row.token, this.core.ids()]));
      const people: Person[] = input.people.map(row => ({
        id: ids.get(row.token)!, displayToken: row.token,
        relationToDeceased: { kin: row.kin, ...(row.via ? { via: ids.get(row.via)! } : {}), label: row.label, claim: "REPORTED_CLAIM", evidence: [] },
        sexReported: row.sex, alive: { state: reported(row.alive) }, minor: row.minor,
        ...(row.guardian ? { guardianPersonId: ids.get(row.guardian)! } : {}),
        // A guardian who is also the applicant has an interest of their own in the minor's answers.
        guardianConflict: Boolean(row.guardian && input.people.find(other => other.token === row.guardian)?.isApplicant),
        isApplicant: row.isApplicant, protected: false, language: row.language,
        // Elderly heirs and heirs without their own phone are met in person on day 0; nobody starts on IVR.
        channelPlan: row.elderly || !row.ownPhone ? "IN_PERSON_DAY0" : "LIVE_CALL_FIRST",
        contactStatus: "NOT_STARTED", identityTier: "NONE", dnc: false, flags: [], ownPhone: row.ownPhone, elderly: row.elderly, version: 1,
      }));
      for (const row of people) {
        const branch = branchOf(row, people);
        ctx.tx.create(personsPath(ctx.org, scope.id) + "/" + row.id, branch ? { ...row, branchOf: branch } : row);
      }
      const applicantChildLabels = input.applicantChildLabels ??
        input.people.filter(row => row.kin === "CHILD" && !row.via).map(row => row.label);
      ctx.tx.create(familyPath(ctx.org, scope.id), { id: "current", deceased: { token: "D", sexReported: input.deceasedSex }, answers: {},
        applicantChildLabels, version: 1, updatedAt: ctx.now } satisfies StoredFamily);
      const next = this.touch(ctx, "HEIR_DISCOVERY");
      this.core.audit(ctx, "FAMILY_INTAKE_RECORDED");
      return { id: scope.id, status: "FAMILY_RECORDED", version: next.version, count: people.length };
    });
  }

  /**
   * Someone left out of the first list. Adding can only widen who must be told, so one person may do it; the old contact
   * list is thrown away, which keeps the file from reading as complete until the rules run again with the newcomer.
   */
  async addPerson(scope: Scope, request: WriteInput, input: { kin: Person["relationToDeceased"]["kin"]; sex: Person["sexReported"]; alive: Person["alive"]["state"]; language: Person["language"];
    through?: string; minor: boolean; elderly: boolean; ownPhone: boolean }) {
    return this.core.write(scope, request, { roles: ["OPERATOR", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      if (!await ctx.tx.get(familyPath(ctx.org, scope.id))) throw block("FAMILY_REQUIRED");
      const people = await this.persons(ctx.tx, ctx.org, scope.id);
      if (people.length >= 40) throw block("FAMILY_GRAPH_INVALID");
      const via = input.through ? people.find(row => row.displayToken === input.through) : undefined;
      if (input.through && !via) throw block("FAMILY_GRAPH_INVALID");
      const token = "H" + (Math.max(0, ...people.map(row => Number(row.displayToken.slice(1)))) + 1);
      const person: Person = {
        id: this.core.ids(), displayToken: token,
        relationToDeceased: { kin: input.kin, ...(via ? { via: via.id } : {}), label: input.kin.toLowerCase(), claim: "REPORTED_CLAIM", evidence: [] },
        sexReported: input.sex, alive: { state: reported(input.alive) }, minor: input.minor, guardianConflict: false, isApplicant: false, protected: false, language: input.language,
        channelPlan: input.elderly || !input.ownPhone ? "IN_PERSON_DAY0" : "LIVE_CALL_FIRST",
        contactStatus: "NOT_STARTED", identityTier: "NONE", dnc: false, flags: [], ownPhone: input.ownPhone, elderly: input.elderly, version: 1,
      };
      const branch = branchOf(person, [...people, person]);
      ctx.tx.create(personsPath(ctx.org, scope.id) + "/" + person.id, branch ? { ...person, branchOf: branch } : person);
      ctx.tx.remove(rulesPath(ctx.org, scope.id));
      const next = this.touch(ctx, "HEIR_DISCOVERY");
      this.core.audit(ctx, "PERSON_ADDED", person.id);
      return { id: person.id, status: "PERSON_ADDED", version: next.version };
    });
  }

  async answers(scope: Scope, request: WriteInput, input: FamilyAnswers) {
    return this.core.write(scope, request, { ...operatorWrite, case: scope.id }, async ctx => {
      const family = await ctx.tx.get<StoredFamily>(familyPath(ctx.org, scope.id));
      if (!family) throw block("FAMILY_REQUIRED");
      const daughters = input.daughters ? { ...family.answers.daughters, ...input.daughters } : family.answers.daughters;
      ctx.tx.put(familyPath(ctx.org, scope.id), { ...family, answers: { ...family.answers, ...input, ...(daughters ? { daughters } : {}) },
        version: family.version + 1, updatedAt: ctx.now });
      // A new answer (a will, a religion) can change who must be asked: the old list is not kept.
      ctx.tx.remove(rulesPath(ctx.org, scope.id));
      const next = this.touch(ctx);
      this.core.audit(ctx, "FAMILY_ANSWERS_RECORDED");
      return { id: scope.id, status: "ANSWERS_RECORDED", version: next.version };
    });
  }

  async run(scope: Scope, request: WriteInput) {
    return this.core.write(scope, request, { ...operatorWrite, case: scope.id }, async ctx => {
      const family = await ctx.tx.get<StoredFamily>(familyPath(ctx.org, scope.id));
      if (!family) throw block("FAMILY_REQUIRED");
      const people = await this.persons(ctx.tx, ctx.org, scope.id);
      const result = succession(people, family.deceased.sexReported, family.answers);
      const previous = await ctx.tx.get<StoredRules>(rulesPath(ctx.org, scope.id));
      const revision = (previous?.revision ?? 0) + 1;
      // Rules only ever add flags; closing one is a separate two-person step.
      const raised: Omit<Flag, "id" | "createdAt">[] = siblingCompare(people, family.applicantChildLabels).map(finding => ({
        kind: finding.kind, raisedBy: "RULES", persons: finding.persons, evidence: [] }));
      if (result.routing.some(code => ["MUSLIM_LAW_REVIEW", "INDIAN_SUCCESSION_ACT_REVIEW", "PERSONAL_LAW_UNCONFIRMED"].includes(code))) {
        raised.push({ kind: "PERSONAL_LAW_ROUTE", raisedBy: "RULES", persons: [], evidence: [] });
      }
      const fresh: [string, Flag][] = [];
      for (const flag of raised) {
        const id = digest([flag.kind, flag.persons]).slice(0, 24);
        const path = casePath(ctx.org, scope.id) + "/flags/" + id;
        if (!fresh.some(([seen]) => seen === path) && !await ctx.tx.get(path)) fresh.push([path, { ...flag, id, createdAt: ctx.now }]);
      }
      ctx.tx.put(rulesPath(ctx.org, scope.id), { ...result, id: "current", revision, checkedAt: ctx.now } satisfies StoredRules);
      for (const [path, flag] of fresh) ctx.tx.create(path, flag);
      const next = this.touch(ctx);
      this.core.audit(ctx, "HEIR_RULES_RUN");
      return { id: scope.id, status: "RULES_RECORDED", version: next.version, revision, count: result.contactList.length };
    });
  }

  async rules(scope: Scope) {
    return this.core.read(scope, async (_row, reader) => {
      const result = await reader.get<StoredRules>(rulesPath(scope.org, scope.id));
      if (!result) throw hidden();
      const flags = await reader.list<Flag>(casePath(scope.org, scope.id) + "/flags", { order: "createdAt", limit: 60 });
      return { revision: result.revision, checkedAt: result.checkedAt, contactList: result.contactList,
        openQuestions: result.openQuestions, routing: result.routing, flags: flags.map(flag => ({ id: flag.id, kind: flag.kind, persons: flag.persons, raisedBy: flag.raisedBy, closed: Boolean(flag.closedBy) })) };
    }, readers);
  }

  async list(scope: Scope) {
    const { rows, role, now } = await this.core.read(scope, async (_row, reader, now, member) =>
      ({ rows: await this.persons(reader, scope.org, scope.id), role: member.role, now }), readers);
    await this.auditProtected(scope, role, rows.filter(row => row.protected).map(row => row.id));
    return { items: rows.map(row => projectProtected(personView(maskDuress(row, role)), role)), checkedAt: now };
  }

  async person(scope: Scope, personId: string) {
    const { row, member } = await this.core.read(scope, async (_row, reader, _now, member) => {
      const row = await reader.get<Person>(personsPath(scope.org, scope.id) + "/" + personId);
      if (!row) throw hidden();
      return { row, member };
    }, readers);
    if (row.protected) await this.auditProtected(scope, member.role, [row.id]);
    return projectProtected(personView(maskDuress(row, member.role)), member.role);
  }

  /** S03: every view of a protected heir's full record by central staff leaves an audit entry. */
  private async auditProtected(scope: Scope, role: Role, ids: string[]) {
    if (!ids.length || !seesProtected(role)) return;
    const now = this.core.clock();
    await this.core.store.transaction(async tx => {
      for (const target of ids) {
        const id = this.core.ids();
        tx.create(orgPath(scope.org) + "/audit/" + id,
          { id, kind: "PROTECTED_RECORD_VIEWED", actor: scope.uid, occurredAt: now, caseId: scope.id, target });
      }
    });
  }

  /** L05: the heir's own list of siblings, taken before they hear the applicant's version. */
  async siblingList(scope: Scope, request: WriteInput, personId: string, labels: string[]) {
    return this.updatePerson(scope, request, personId, "SIBLING_LIST_RECORDED", (row, ctx) => {
      if (row.siblingList) throw conflict("SIBLING_LIST_EXISTS");
      return { ...row, siblingList: { labels, recordedAt: ctx.now, recordedBy: ctx.member.uid } };
    });
  }

  /** L07/A07: a death claim never removes a person until the certificate and every route to them are checked. */
  async deathClaim(scope: Scope, request: WriteInput, personId: string, input: DeathEvidence & { certificate?: Pointer }) {
    return this.updatePerson(scope, request, personId, "DEATH_CLAIM_RECORDED", async (row, ctx) => {
      const people = await this.persons(ctx.tx, ctx.org, scope.id);
      if (row.heardAt && ctx.member.role !== "CENTRAL_REVIEWER") throw block("PERSON_ANSWERED_ALIVE");
      const outcome = deathClaim(row, people, input);
      const second = ctx.member.role === "CENTRAL_REVIEWER" && Boolean(row.alive.claimBy) && row.alive.claimBy !== ctx.member.uid;
      if (outcome.state === "DEATH_VERIFIED" && !second) outcome.state = "REPORTED_DECEASED";
      const flags = outcome.state === "DEATH_VERIFIED" ? row.flags.filter(flag => flag !== "DEATH_CLAIM_UNVERIFIED")
        : [...new Set([...row.flags, "DEATH_CLAIM_UNVERIFIED" as const])];
      // shortcut: alerts are queued as records here; delivery arrives with the Alert milestone (M8).
      const claimId = this.core.ids();
      ctx.tx.create(casePath(ctx.org, scope.id) + "/deathClaims/" + claimId, { id: claimId, personId, ...outcome, at: ctx.now, by: ctx.member.uid });
      return { ...row, flags, alive: { state: outcome.state, claimBy: ctx.member.uid, ...(input.certificate ? { evidence: [input.certificate] } : {}) } };
    }, [...new Set<Role>([...caseRoles, "CENTRAL_REVIEWER"])]);
  }

  private async updatePerson(scope: Scope, request: WriteInput, personId: string, status: string,
    change: (row: Person, ctx: Context) => Person | Promise<Person>, roles: Role[] = caseRoles) {
    return this.core.write(scope, request, { roles, match: true, open: true, case: scope.id }, async ctx => {
      const path = personsPath(ctx.org, scope.id) + "/" + personId;
      const row = await ctx.tx.get<Person>(path);
      if (!row) throw hidden();
      const updated = await change(row, ctx);
      ctx.tx.put(path, { ...updated, version: row.version + 1 });
      const next = this.touch(ctx);
      this.core.audit(ctx, status, personId);
      return { id: personId, status, version: next.version };
    });
  }
}
