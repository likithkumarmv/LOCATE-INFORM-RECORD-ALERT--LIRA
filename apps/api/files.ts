import { block, conflict, deny, hidden } from "../../packages/contracts/errors.js";
import type { CaseRecord, Flag, Freeze, IdentityTier, Person, Referral, Role, Statement } from "../../packages/contracts/model.js";
import { exportFooter, secondHumanOk, unreached, type TwoPersonKind } from "../../packages/domain/invariants.js";
import { seesProtected } from "../../packages/domain/protected.js";
import { readiness, sameDayPatterns } from "../../packages/domain/readiness.js";
import { canonical } from "../../packages/domain/statements.js";
import type { Reader } from "../../packages/firebase/store.js";
import type { Printer } from "../../packages/reporting/print.js";
import { casePath, Core, type Context, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { Outreach } from "./outreach.js";
import type { Statements } from "./statements.js";
import type { TransLog } from "./translog.js";

type Kind = TwoPersonKind | "SUBMIT_TO_VA";
interface Approval { id: string; kind: Kind; target: string; proposedBy: string; proposedAt: string; state: "PENDING" | "APPLIED"; decidedBy?: string; decidedAt?: string; detail: Record<string, unknown> }
type Rules = { contactList: { personId: string }[]; openQuestions: string[]; routing: string[] };
type OpenFreeze = Freeze & { previousStage: CaseRecord["stage"] };

const freezers: Role[] = ["REVIEWER", "DLSA_PARTNER", "SAFETY_LEAD"];
/** Lifting a freeze is not the desk reviewer's call. */
const lifters: Role[] = ["DLSA_PARTNER", "SAFETY_LEAD"];
const readers: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"];

/** M5: readiness (V3), two-person rules (V15), freeze (A12), referrals (V20), submit-to-VA (A05) and the evidence pack (R11). */
export class Files {
  constructor(readonly core: Core, private readonly log: TransLog, private readonly statements: Statements,
    private readonly outreach: Outreach, private readonly printer: Printer) {}

  private path(org: string, caseId: string, rest: string) { return casePath(org, caseId) + "/" + rest; }

  async state(reader: Reader, org: string, caseId: string) {
    const [people, rules, flags, freezes, statements, holds, visitChecks] = await Promise.all([
      reader.list<Person>(this.path(org, caseId, "persons"), { limit: 41 }),
      reader.get<Rules>(this.path(org, caseId, "heirs/rules")),
      reader.list<Flag>(this.path(org, caseId, "flags"), { limit: 100 }),
      reader.list<Freeze>(this.path(org, caseId, "freezes"), { limit: 100 }),
      reader.list<Statement>(this.path(org, caseId, "statements"), { limit: 500 }),
      reader.list<{ code: string; releasedAt?: string; expiresAt?: string }>(this.path(org, caseId, "holds"), { limit: 60 }),
      reader.list<{ id: string; confirmedBy?: string }>(this.path(org, caseId, "visitChecks"), { limit: 500 }),
    ]);
    const confirmedAt: Record<string, string> = {};
    const confirmedVisits = new Set(visitChecks.filter(row => row.confirmedBy).map(row => row.id));
    for (const row of statements.filter(item => item.status === "RECORDED").sort((a, b) => a.version - b.version)) {
      const person = people.find(item => item.id === row.personId);
      if (person?.contactStatus !== "HEARD_CONFIRMED" || row.answers.some(answer => ["MISSING_PERSON", "WRONG", "DISPUTE"].includes(answer.value))) continue;
      if (row.channel === "IN_PERSON" && !confirmedVisits.has(row.id)) continue;
      confirmedAt[row.personId] = row.createdAt;
    }
    const tree = await reader.get<{ treeMembers?: number; treeChecked?: boolean }>(this.path(org, caseId, "v2/filing"));
    const result = readiness({ people, rules: rules ?? undefined, flags, freezes, confirmedAt, listProven: Boolean(tree?.treeChecked) && tree?.treeMembers === people.length });
    // An open hold (watchlist match, fraud report) keeps the file from reading as complete.
    const held = [...new Set(holds.filter(row => !row.releasedAt).map(row => "HOLD:" + row.code))];
    return { people, rules, flags, freezes, statements, confirmedAt, result: held.length ? { state: "INCOMPLETE" as const, reasons: [...result.reasons, ...held] } : result };
  }

  async readiness(scope: Scope) {
    return this.core.read(scope, async (row, reader, now) => ({ ...(await this.state(reader, scope.org, scope.id)).result, version: row.version, checkedAt: now }), readers);
  }

  /** V15: what is waiting for a second person, so the desk can show who proposed and hide the button from them. */
  async approvals(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => ({ checkedAt: now,
      items: (await reader.list<Approval>(this.path(scope.org, scope.id, "approvals"), { limit: 200 })).map(row =>
        ({ kind: row.kind, target: row.target, proposedBy: row.proposedBy, proposedAt: row.proposedAt, state: row.state, mine: row.proposedBy === scope.uid })) }), readers);
  }

  private bump(ctx: Context, caseId: string, kind: string, target: string, stage?: CaseRecord["stage"]) {
    const next = { ...ctx.record!, ...(stage ? { stage } : {}), version: ctx.record!.version + 1, updatedAt: ctx.now };
    ctx.tx.put(casePath(ctx.org, caseId), next);
    this.core.audit(ctx, kind, target);
    return next.version;
  }

  /**
   * One route, two people: the first call records a proposal, a second call by a different person in a deciding role applies it.
   * `check` runs at both steps and must return the same facts, so nothing is applied on changed facts.
   */
  private async twoPerson(scope: Scope, request: WriteInput, kind: Kind, target: string, roles: { propose: Role[]; decide: Role[] },
    check: (ctx: Context) => Promise<Record<string, unknown>>, apply: (ctx: Context, approval: Approval) => Promise<CaseRecord["stage"] | void>,
    after?: () => Promise<void>) {
    let applied = false;
    const receipt = await this.core.write(scope, request, { roles: [...roles.propose, ...roles.decide], match: true, open: true, case: scope.id }, async ctx => {
      applied = false;
      const path = this.path(ctx.org, scope.id, "approvals/" + kind + "-" + target);
      const pending = await ctx.tx.get<Approval>(path);
      const detail = await check(ctx);
      // A proposal made on facts that have since changed can never be confirmed, so a proposer may replace it.
      if (!pending || pending.state !== "PENDING" || (roles.propose.includes(ctx.member.role) && digest(detail) !== digest(pending.detail))) {
        if (!roles.propose.includes(ctx.member.role)) throw conflict("NOTHING_PROPOSED");
        ctx.tx.put(path, { id: kind + "-" + target, kind, target, proposedBy: ctx.member.uid, proposedAt: ctx.now, state: "PENDING", detail } satisfies Approval);
        return { id: target, status: kind + "_PROPOSED", version: this.bump(ctx, scope.id, kind + "_PROPOSED", target) };
      }
      if (!roles.decide.includes(ctx.member.role)) throw deny();
      if (!secondHumanOk(pending.proposedBy, ctx.member.uid)) throw block("SECOND_PERSON_REQUIRED");
      if (digest(detail) !== digest(pending.detail)) throw conflict("FACTS_CHANGED_SINCE_PROPOSAL");
      const stage = await apply(ctx, pending);
      ctx.tx.put(path, { ...pending, state: "APPLIED", decidedBy: ctx.member.uid, decidedAt: ctx.now });
      applied = true;
      return { id: target, status: kind + "_APPLIED", version: this.bump(ctx, scope.id, kind + "_APPLIED", target, stage || undefined) };
    });
    if (applied && after) await after();
    return receipt;
  }

  private async person(ctx: Context, caseId: string, personId: string) {
    const row = await ctx.tx.get<Person>(this.path(ctx.org, caseId, "persons/" + personId));
    if (!row) throw hidden();
    return row;
  }
  private savePerson(ctx: Context, caseId: string, row: Person) {
    ctx.tx.put(this.path(ctx.org, caseId, "persons/" + row.id), { ...row, version: row.version + 1 });
  }
  private central = { propose: ["OPERATOR"] as Role[], decide: ["CENTRAL_REVIEWER"] as Role[] };

  /** V15 + T76: "not reached" is a two-person decision on a heir the ladder tried, and it keeps the file INCOMPLETE. */
  async notReached(scope: Scope, request: WriteInput, personId: string) {
    return this.twoPerson(scope, request, "NOT_REACHED", personId, this.central, async ctx => {
      const row = await this.person(ctx, scope.id, personId);
      if (row.heardAt || !row.ladder || row.contactStatus === "NOT_REACHED_NOT_INFORMED") throw block("NOT_ELIGIBLE_FOR_NOT_REACHED");
      return { personId, status: row.contactStatus };
    }, async ctx => {
      const row = await this.person(ctx, scope.id, personId);
      this.savePerson(ctx, scope.id, { ...row, contactStatus: "NOT_REACHED_NOT_INFORMED" });
    });
  }

  async closeFlag(scope: Scope, request: WriteInput, flagId: string, reason: string) {
    return this.twoPerson(scope, request, "CLOSE_FLAG", flagId, this.central, async ctx => {
      const flag = await ctx.tx.get<Flag>(this.path(ctx.org, scope.id, "flags/" + flagId));
      if (!flag) throw hidden();
      if (flag.closedBy) throw block("FLAG_ALREADY_CLOSED");
      return { flagId, reason };
    }, async (ctx, approval) => {
      const flag = await ctx.tx.get<Flag>(this.path(ctx.org, scope.id, "flags/" + flagId));
      ctx.tx.put(this.path(ctx.org, scope.id, "flags/" + flagId), { ...flag!, closedBy: [approval.proposedBy, ctx.member.uid], closeReason: reason });
    });
  }

  async acceptIdentity(scope: Scope, request: WriteInput, personId: string, tier: Exclude<IdentityTier, "NONE">) {
    return this.twoPerson(scope, request, "ACCEPT_IDENTITY", personId, this.central, async ctx => {
      await this.person(ctx, scope.id, personId);
      return { personId, tier };
    }, async ctx => {
      const row = await this.person(ctx, scope.id, personId);
      this.savePerson(ctx, scope.id, { ...row, identityTier: tier });
    });
  }

  /** A05: operator proposes, an independent reviewer confirms on unchanged readiness; every heir is told at the same moment. */
  async submitToVa(scope: Scope, request: WriteInput) {
    let sends: (() => Promise<void>)[] = [];
    return this.twoPerson(scope, request, "SUBMIT_TO_VA", "file", { propose: ["OPERATOR"], decide: ["REVIEWER"] }, async ctx => {
      const state = await this.state(ctx.tx, ctx.org, scope.id);
      if (!state.rules) throw block("RULES_REQUIRED");
      if (state.result.reasons.includes("FROZEN")) throw block("CASE_FROZEN");
      if (ctx.record!.stage === "SUBMITTED_TO_VA") throw conflict("ALREADY_SUBMITTED");
      // T49: turn the same-day pattern into a flag that two people must close.
      for (const pattern of sameDayPatterns(state.people, state.confirmedAt)) {
        if (state.flags.some(flag => flag.kind === "SAME_DAY_FEMALE_CONFIRMATIONS" && flag.sameDayKey === pattern.key)) continue;
        const id = digest(["SAME_DAY_FEMALE_CONFIRMATIONS", pattern.key]).slice(0, 24);
        ctx.tx.create(this.path(ctx.org, scope.id, "flags/" + id), { id, kind: "SAME_DAY_FEMALE_CONFIRMATIONS", raisedBy: "RULES", persons: pattern.persons, evidence: [], createdAt: ctx.now, sameDayKey: pattern.key } satisfies Flag & { id: string });
      }
      return { label: state.result.state, reasons: state.result.reasons };
    }, async ctx => {
      sends = [];
      const state = await this.state(ctx.tx, ctx.org, scope.id);
      const content = canonical({ caseId: scope.id, label: state.result.state, reasons: state.result.reasons,
        statements: state.statements.map(row => row.leafHash).sort(), submittedAt: ctx.now });
      await this.log.append(ctx.tx, ctx.org, "FILE_SUBMITTED", await this.statements.caseHash(ctx.org, scope.id), content, ctx.now);
      sends = (await this.outreach.notifyAll(ctx.tx, ctx.org, scope.id, "FILE_SUBMITTED_KN", { label: state.result.state }, ctx.now)).sends;
      return "SUBMITTED_TO_VA";
    }, async () => { for (const send of sends) await send(); });
  }

  /** A12: the stop button. Freezing is logged; the file cannot be submitted until it is lifted. */
  async freeze(scope: Scope, request: WriteInput, reasonCode: string) {
    return this.core.write(scope, request, { roles: freezers, match: true, open: true, case: scope.id }, async ctx => {
      const open = (await ctx.tx.list<Freeze>(this.path(ctx.org, scope.id, "freezes"), { limit: 100 })).find(row => !row.liftedAt);
      if (open) throw conflict("ALREADY_FROZEN");
      const by: Freeze["by"] = ctx.member.role === "DLSA_PARTNER" ? "DLSA" : "REVIEWER";
      const body = { id: this.core.ids(), caseId: scope.id, by, at: ctx.now, reasonCode };
      const leaf = await this.log.append(ctx.tx, ctx.org, "FREEZE", await this.statements.caseHash(ctx.org, scope.id), canonical(body), ctx.now);
      ctx.tx.create(this.path(ctx.org, scope.id, "freezes/" + body.id), { ...body, leafIndex: leaf.index, previousStage: ctx.record!.stage } satisfies OpenFreeze);
      return { id: body.id, status: "FROZEN", version: this.bump(ctx, scope.id, "CASE_FROZEN", body.id, "FROZEN") };
    });
  }

  async unfreeze(scope: Scope, request: WriteInput) {
    return this.core.write(scope, request, { roles: lifters, match: true, case: scope.id }, async ctx => {
      const open = (await ctx.tx.list<OpenFreeze>(this.path(ctx.org, scope.id, "freezes"), { limit: 100 })).find(row => !row.liftedAt);
      if (!open) throw block("NOT_FROZEN");
      ctx.tx.put(this.path(ctx.org, scope.id, "freezes/" + open.id), { ...open, liftedAt: ctx.now });
      return { id: open.id, status: "UNFROZEN", version: this.bump(ctx, scope.id, "CASE_UNFROZEN", open.id, open.previousStage) };
    });
  }

  /** I08/V20: referrals need the heir's consent; mediation is blocked while any listed heir is unreached or a minor is involved. */
  async referral(scope: Scope, request: WriteInput, input: Pick<Referral, "personId" | "to" | "kind">) {
    return this.core.write(scope, request, { roles: ["OPERATOR", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const row = await this.person(ctx, scope.id, input.personId);
      if (!row.consentId) throw block("CONSENT_REQUIRED");
      const state = await this.state(ctx.tx, ctx.org, scope.id);
      const listed = new Set(state.rules?.contactList.map(item => item.personId) ?? []);
      const blockedReason: Referral["blockedReason"] = input.kind !== "MEDIATION" ? undefined
        : state.people.some(person => person.minor) ? "MINOR_INVOLVED"
        : state.people.some(person => listed.has(person.id) && unreached(person)) ? "UNREACHED_HEIR"
        : (await ctx.tx.get<{ forgerySuspected?: boolean }>(this.path(ctx.org, scope.id, "v2/profile")))?.forgerySuspected ? "FORGERY_SUSPECTED"
        : state.people.some(person => person.protected) ? "HEIR_PROTECTED" : undefined;
      const referral: Referral = { id: this.core.ids(), ...input, consentId: row.consentId, state: blockedReason ? "BLOCKED" : "OFFERED", ...(blockedReason ? { blockedReason } : {}) };
      ctx.tx.create(this.path(ctx.org, scope.id, "referrals/" + referral.id), referral);
      const status = blockedReason ? "REFERRAL_BLOCKED_" + blockedReason : "REFERRAL_OFFERED";
      return { id: referral.id, status, version: this.bump(ctx, scope.id, status, referral.id) };
    });
  }

  /** R11: statements with inclusion proofs against the latest signed head, for a Tahsildar inquiry (BSA s.63). */
  async evidencePack(scope: Scope) {
    const statements = await this.core.read(scope, async (_row, reader) =>
      reader.list<Statement>(this.path(scope.org, scope.id, "statements"), { limit: 500 }), ["CENTRAL_REVIEWER"]);
    const head = await this.log.latest(scope.org).catch(() => { throw block("LOG_HEAD_REQUIRED"); });
    const items = [];
    for (const row of statements.filter(item => item.leafIndex < head.size).sort((a, b) => a.leafIndex - b.leafIndex)) {
      const proof = await this.log.proof(scope.org, row.leafIndex, head.size);
      items.push({ statementId: row.id, version: row.version, status: row.status, leafIndex: row.leafIndex, leafHash: row.leafHash, proof: proof.proof });
    }
    return { head, items, pending: statements.filter(item => item.leafIndex >= head.size).length, footer: exportFooter };
  }

  /** The VA packet: COMPLETE or INCOMPLETE with reasons, heir status by token only; protected heirs show nothing but their token (V8). */
  async vaPacket(scope: Scope) {
    const { state, role } = await this.core.read(scope, async (_row, reader, _now, member) =>
      ({ state: await this.state(reader, scope.org, scope.id), role: member.role }), readers);
    const label = state.result.state === "COMPLETE" ? "COMPLETE: every listed heir heard and confirmed" : "INCOMPLETE: do not treat as a complete heir record";
    return this.printer.pdf({ locale: "en", title: "LIRA heir notice record", subheading: label, footer: "LIRA VA packet",
      sections: [
        { heading: "Why this file is " + state.result.state, lines: state.result.reasons.length ? state.result.reasons : ["No open reason"] },
        { heading: "People who may be heirs", lines: state.people.map(person => person.protected && !seesProtected(role)
          ? person.displayToken + ": protected (handled by central staff)" : person.displayToken + ": " + person.contactStatus) },
        { heading: "Statement log hashes", lines: state.statements.map(row => "v" + row.version + " " + row.leafHash) },
      ] });
  }
}
