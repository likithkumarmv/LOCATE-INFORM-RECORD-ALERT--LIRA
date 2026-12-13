import { block, conflict, hidden } from "../../packages/contracts/errors.js";
import type { AnswerValue, ConsentArtefact, ContactPoint, IdentityTier, Person, Statement, StatementAnswer } from "../../packages/contracts/model.js";
import { tierFor } from "../../packages/domain/identity.js";
import { normalizeNumber } from "../../packages/domain/numberProvenance.js";
import type { ContactKeys, TelephonyPort } from "../../packages/domain/ports.js";
import { seesProtected } from "../../packages/domain/protected.js";
import { canonical, judge } from "../../packages/domain/statements.js";
import { normalizeReceiptCode, receiptCode, validReceiptCode } from "../../packages/domain/translog.js";
import type { Transaction } from "../../packages/firebase/store.js";
import { casePath, Core, orgPath, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { TransLog } from "./translog.js";

const scriptVersion = "first-contact-kn-v1";
const readbackPerDay = 5;
const statementsPath = (org: string, caseId: string) => casePath(org, caseId) + "/statements";
const personPath = (org: string, caseId: string, personId: string) => casePath(org, caseId) + "/persons/" + personId;

/** M4: heir statements (Record), consent artefacts, receipt codes and read-back. Statements are never edited (V18). */
export class Statements {
  constructor(readonly core: Core, private readonly keys: ContactKeys, private readonly log: TransLog, private readonly telephony: TelephonyPort) {}

  caseHash(org: string, caseId: string) { return this.keys.lookup("case:" + org + ":" + caseId); }

  /** Records one statement version and its log leaf inside the caller's transaction. */
  async record(tx: Transaction, input: { org: string; caseId: string; person: Person; channel: Statement["channel"]; contactRef: string; answers: StatementAnswer[]; identityTier: IdentityTier; now: string }) {
    const history = (await tx.list<Statement>(statementsPath(input.org, input.caseId), { filters: [["personId", "==", input.person.id]], limit: 100 }))
      .sort((a, b) => a.version - b.version);
    const outcome = judge({ answers: input.answers, channel: input.channel, identityTier: input.identityTier, contactRef: input.contactRef, now: input.now, history });
    const previous = history.at(-1);
    const version = (previous?.version ?? 0) + 1;
    const id = input.person.id + "-v" + version;
    const body = {
      id, personId: input.person.id, caseId: input.caseId, version, ...(previous ? { prevLeafHash: previous.leafHash } : {}),
      channel: input.channel, contactRef: input.contactRef, itemsRead: input.answers.map(answer => ({ code: answer.itemCode, textSha256: digest([scriptVersion, answer.itemCode]) })),
      answers: input.answers, againstInterest: outcome.againstInterest, status: outcome.status,
      ...(outcome.noLegalEffectNote ? { noLegalEffectNote: true } : {}), identityTierAtTime: input.identityTier, createdAt: input.now,
    };
    const leaf = await this.log.append(tx, input.org, "STATEMENT", await this.caseHash(input.org, input.caseId), canonical(body), input.now);
    const code = receiptCode(await this.keys.lookup("receipt-seed:" + leaf.leafHash));
    const receiptCodeHmac = await this.keys.lookup("receipt:" + code);
    const statement: Statement = { ...body, leafIndex: leaf.index, leafHash: leaf.leafHash, receiptCodeHmac };
    tx.create(statementsPath(input.org, input.caseId) + "/" + id, statement);
    tx.create(orgPath(input.org) + "/receipts/" + receiptCodeHmac, { id: receiptCodeHmac, caseId: input.caseId, personId: input.person.id, statementId: id });
    return { statement, outcome, code };
  }

  async consent(tx: Transaction, input: { org: string; caseId: string; person: Person; via: ConsentArtefact["givenVia"]; now: string }) {
    const body = { id: this.core.ids(), personId: input.person.id, purpose: "HEIR_NOTICE_RECORD_AND_ALERTS",
      dataItems: ["statement", "contact_point", "alert_preferences"], recipients: ["VA"] as ConsentArtefact["recipients"],
      validUntil: new Date(Date.parse(input.now) + 3 * 365 * 86_400_000).toISOString(), givenVia: input.via };
    const leaf = await this.log.append(tx, input.org, "CONSENT", await this.caseHash(input.org, input.caseId), canonical(body), input.now);
    const artefact: ConsentArtefact = { ...body, leafIndex: leaf.index };
    tx.create(casePath(input.org, input.caseId) + "/consents/" + artefact.id, artefact);
    return artefact;
  }

  /** Receipt SMS after consent (R06): the code only, which reads back nothing without the heir's own number. */
  async sendReceipt(point: ContactPoint, statement: Statement, attemptToken: string) {
    const code = receiptCode(await this.keys.lookup("receipt-seed:" + statement.leafHash));
    const to = await this.keys.open(point.cipher);
    await this.telephony.sendSms({ templateId: "RECEIPT_KN", vars: { code }, to, attemptToken });
  }

  private async bump(tx: Transaction, org: string, caseId: string, now: string) {
    const record = await tx.get<{ version: number }>(casePath(org, caseId));
    const next = { ...record!, version: record!.version + 1, updatedAt: now };
    tx.put(casePath(org, caseId), next);
    return next.version;
  }

  /** R02: a human decides what a spoken answer meant; the decision is a new statement version, never an edit. */
  async spokenReview(scope: Scope, request: WriteInput, statementId: string, input: { answers: { itemCode: string; value: AnswerValue }[] }) {
    return this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const current = await ctx.tx.get<Statement>(statementsPath(ctx.org, scope.id) + "/" + statementId);
      if (!current) throw hidden();
      if (current.status !== "PENDING_SPOKEN_REVIEW") throw block("NO_SPOKEN_REVIEW_PENDING");
      // Versions never change, so only the latest one may be reviewed; otherwise a second review adds a conflicting version.
      const versions = await ctx.tx.list<Statement>(statementsPath(ctx.org, scope.id), { filters: [["personId", "==", current.personId]], limit: 100 });
      if (versions.some(row => row.version > current.version)) throw conflict("STATEMENT_SUPERSEDED");
      const person = await ctx.tx.get<Person>(personPath(ctx.org, scope.id, current.personId));
      const reviewed = current.answers.map(answer => {
        if (answer.mode !== "SPOKEN") return answer;
        const decided = input.answers.find(row => row.itemCode === answer.itemCode);
        if (!decided) throw block("SPOKEN_ANSWER_UNREVIEWED");
        return { ...answer, value: decided.value, spokenReview: { reviewer: ctx.member.uid, at: ctx.now } };
      });
      const { statement, outcome } = await this.record(ctx.tx, { org: ctx.org, caseId: scope.id, person: person!, channel: current.channel, contactRef: current.contactRef,
        answers: reviewed, identityTier: current.identityTierAtTime, now: ctx.now });
      ctx.tx.put(personPath(ctx.org, scope.id, person!.id), { ...person!, contactStatus: outcome.contactStatus, version: person!.version + 1 });
      this.core.audit(ctx, "SPOKEN_ANSWERS_REVIEWED", statement.id);
      return { id: statement.id, status: statement.status, version: await this.bump(ctx.tx, ctx.org, scope.id, ctx.now) };
    });
  }

  /** In-person readback (spec 6.1); identity is Tier B with the heir's own code or a referee. */
  async inPerson(scope: Scope, request: WriteInput, input: { personId: string; answers: { itemCode: string; value: AnswerValue }[]; heirCodeOk: boolean; referee: boolean; refereeName?: string; consent: boolean }) {
    return this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      const person = await ctx.tx.get<Person>(personPath(ctx.org, scope.id, input.personId));
      if (!person) throw hidden();
      const identityTier = tierFor({ channel: "IN_PERSON", ownPhone: person.ownPhone, heirCodeOk: input.heirCodeOk, referee: input.referee });
      // Each submission is its own contact; a repeat on the same day still cannot confirm V5 (day rule in judge).
      const objecting = await this.objectionOpen(ctx.tx, ctx.org, scope.id, person);
      const { statement, outcome } = await this.record(ctx.tx, { org: ctx.org, caseId: scope.id, person, channel: "IN_PERSON", contactRef: "visit-" + this.core.ids(),
        answers: input.answers.map(answer => ({ ...answer, mode: "IN_PERSON" as const })), identityTier, now: ctx.now });
      // "All is fine" is the answer worth faking, so it needs proof of who spoke and a second staff member.
      // A dispute only ever holds the file back, so it counts at once.
      // Desk staff cannot talk an objection away: only the heir by phone, or a central reviewer with a reference, can end it.
      if (objecting && !["HEARD_DISPUTED", "OBJECTION_PENDING"].includes(outcome.contactStatus)) throw block("OBJECTION_STANDS");
      const clean = outcome.contactStatus === "HEARD_CONFIRMED";
      if (clean && !input.heirCodeOk && !(input.referee && input.refereeName?.trim())) throw block("IDENTITY_PROOF_REQUIRED");
      if (clean) {
        ctx.tx.create(casePath(ctx.org, scope.id) + "/visitChecks/" + statement.id, { id: statement.id, personId: person.id, recordedBy: ctx.member.uid, consent: input.consent,
          identityTier, ...(input.refereeName ? { refereeName: input.refereeName.trim() } : {}), at: ctx.now });
        ctx.tx.put(personPath(ctx.org, scope.id, person.id), { ...person, contactStatus: "PENDING_PRIVATE_CONFIRMATION", version: person.version + 1 });
      } else {
        const consent = input.consent ? await this.consent(ctx.tx, { org: ctx.org, caseId: scope.id, person, via: "IN_PERSON", now: ctx.now }) : undefined;
        ctx.tx.put(personPath(ctx.org, scope.id, person.id), { ...person, heardAt: person.heardAt ?? ctx.now, contactStatus: outcome.contactStatus,
          identityTier: identityTier === "NONE" ? person.identityTier : identityTier, ...(consent ? { consentId: consent.id } : {}), version: person.version + 1 });
      }
      this.core.audit(ctx, "IN_PERSON_STATEMENT_RECORDED", statement.id);
      return { id: statement.id, status: clean ? "AWAITING_SECOND_PERSON" : statement.status, version: await this.bump(ctx.tx, ctx.org, scope.id, ctx.now) };
    });
  }

  private async objectionOpen(reader: Transaction, org: string, caseId: string, person: Person) {
    const history = await reader.list<Statement>(statementsPath(org, caseId), { filters: [["personId", "==", person.id]], limit: 100 });
    return history.some(row => row.createdAt > (person.objectionWithdrawnAt ?? "") && row.answers.some(answer => ["MISSING_PERSON", "WRONG", "DISPUTE"].includes(answer.value)));
  }

  async withdrawObjection(scope: Scope, request: WriteInput, personId: string, reference: string) {
    return this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const person = await ctx.tx.get<Person>(personPath(ctx.org, scope.id, personId));
      if (!person) throw hidden();
      if (!await this.objectionOpen(ctx.tx, ctx.org, scope.id, person)) throw block("NO_OBJECTION_OPEN");
      const id = this.core.ids();
      ctx.tx.create(casePath(ctx.org, scope.id) + "/objectionWithdrawals/" + id, { id, personId, reference, by: ctx.member.uid, at: ctx.now });
      // Withdrawn is not the same as agreed: a fresh confirmation is still needed.
      ctx.tx.put(personPath(ctx.org, scope.id, personId), { ...person, objectionWithdrawnAt: ctx.now, contactStatus: "HEARD_NOT_CONFIRMED", version: person.version + 1 });
      this.core.audit(ctx, "OBJECTION_WITHDRAWN", personId);
      return { id, status: "OBJECTION_WITHDRAWN", version: await this.bump(ctx.tx, ctx.org, scope.id, ctx.now) };
    });
  }

  /** The second staff member checks the visit; only then does the heir count as heard. */
  async confirmVisit(scope: Scope, request: WriteInput, statementId: string) {
    return this.core.write(scope, request, { roles: ["REVIEWER", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const path = casePath(ctx.org, scope.id) + "/visitChecks/" + statementId;
      const check = await ctx.tx.get<{ personId: string; recordedBy: string; consent: boolean; identityTier: IdentityTier; confirmedBy?: string }>(path);
      const statement = await ctx.tx.get<Statement>(statementsPath(ctx.org, scope.id) + "/" + statementId);
      if (!check || !statement) throw hidden();
      if (check.confirmedBy) throw conflict("ALREADY_APPLIED");
      if (check.recordedBy === ctx.member.uid) throw block("SECOND_PERSON_REQUIRED");
      const versions = await ctx.tx.list<Statement>(statementsPath(ctx.org, scope.id), { filters: [["personId", "==", check.personId]], limit: 100 });
      if (versions.some(row => row.version > statement.version)) throw conflict("STATEMENT_SUPERSEDED");
      const person = (await ctx.tx.get<Person>(personPath(ctx.org, scope.id, check.personId)))!;
      // A ticked box is not a meeting. Without a recorded visit (photo and place) only a senior reviewer may accept the yes.
      const visits = await ctx.tx.list<{ channel: string; outcome: string }>(casePath(ctx.org, scope.id) + "/attempts", { filters: [["personId", "==", check.personId]], limit: 200 });
      if (ctx.member.role !== "CENTRAL_REVIEWER" && !visits.some(row => row.channel === "IN_PERSON" && row.outcome === "VISIT_DONE")) throw block("VISIT_PROOF_REQUIRED");
      const consent = check.consent ? await this.consent(ctx.tx, { org: ctx.org, caseId: scope.id, person, via: "IN_PERSON", now: ctx.now }) : undefined;
      ctx.tx.put(personPath(ctx.org, scope.id, person.id), { ...person, heardAt: person.heardAt ?? ctx.now, contactStatus: "HEARD_CONFIRMED",
        identityTier: check.identityTier === "NONE" ? person.identityTier : check.identityTier, ...(consent ? { consentId: consent.id } : {}), version: person.version + 1 });
      ctx.tx.put(path, { ...check, confirmedBy: ctx.member.uid, confirmedAt: ctx.now });
      this.core.audit(ctx, "IN_PERSON_CONFIRMED", statementId);
      return { id: statementId, status: "HEARD_CONFIRMED", version: await this.bump(ctx.tx, ctx.org, scope.id, ctx.now) };
    });
  }

  async list(scope: Scope, personId: string) {
    return this.core.read(scope, async (_row, reader, now, member) => {
      const person = await reader.get<Person>(personPath(scope.org, scope.id, personId));
      if (!person) throw hidden();
      if (person.protected && !seesProtected(member.role)) return { checkedAt: now, items: [] };
      const rows = (await reader.list<Statement>(statementsPath(scope.org, scope.id), { filters: [["personId", "==", personId]], limit: 100 }))
        .sort((a, b) => a.version - b.version);
      const waiting = new Set((await reader.list<{ id: string; confirmedBy?: string }>(casePath(scope.org, scope.id) + "/visitChecks", { limit: 100 })).filter(row => !row.confirmedBy).map(row => row.id));
      return { checkedAt: now, items: rows.map(row => ({ awaitingSecondPerson: waiting.has(row.id), id: row.id, version: row.version, channel: row.channel, status: row.status,
        againstInterest: row.againstInterest, noLegalEffectNote: Boolean(row.noLegalEffectNote), answers: row.answers.map(answer => ({ itemCode: answer.itemCode, mode: answer.mode, value: answer.value })),
        identityTierAtTime: row.identityTierAtTime, leafIndex: row.leafIndex, leafHash: row.leafHash, createdAt: row.createdAt })) };
    }, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"]);
  }

  /** R07: the heir calls and enters their code; only their own number hears their own statement, 5 tries a day (T59). */
  async readback(body: { from: string; org: string; code: string }) {
    const nothing = { found: false };
    const normalized = normalizeNumber("MOBILE", body.from);
    if (!normalized) return nothing;
    const lookup = await this.keys.lookup(normalized);
    const code = normalizeReceiptCode(body.code);
    const codeHmac = await this.keys.lookup("receipt:" + code);
    return this.core.store.transaction(async tx => {
      const now = this.core.clock();
      const limitPath = orgPath(body.org) + "/readbackLimits/" + lookup + "_" + now.slice(0, 10);
      const used = (await tx.get<{ count: number }>(limitPath))?.count ?? 0;
      if (used >= readbackPerDay) return nothing;
      tx.put(limitPath, { id: lookup + "_" + now.slice(0, 10), count: used + 1 });
      if (!validReceiptCode(code)) return nothing;
      const pointer = await tx.get<{ caseId: string; personId: string; statementId: string }>(orgPath(body.org) + "/receipts/" + codeHmac);
      if (!pointer) return nothing;
      const points = await tx.list<ContactPoint>(orgPath(body.org) + "/contactVault", { filters: [["lookupHmac", "==", lookup]], limit: 50 });
      if (!points.some(point => point.personId === pointer.personId && point.caseId === pointer.caseId && !point.blocked)) return nothing;
      const statement = await tx.get<Statement>(statementsPath(body.org, pointer.caseId) + "/" + pointer.statementId);
      if (!statement) return nothing;
      return { found: true, recordedAt: statement.createdAt, status: statement.status,
        items: statement.answers.map(answer => ({ itemCode: answer.itemCode, value: answer.value })) };
    });
  }
}
