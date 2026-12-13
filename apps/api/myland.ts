import { randomBytes, randomInt } from "node:crypto";
import { block, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { CaseRecord, ContactPoint, Person } from "../../packages/contracts/model.js";
import { unreached } from "../../packages/domain/invariants.js";
import { normalizeNumber } from "../../packages/domain/numberProvenance.js";
import type { ContactKeys, TelephonyPort } from "../../packages/domain/ports.js";
import { reconcile } from "../../packages/domain/v2/land.js";
import { disclaimer } from "../../packages/domain/v2/seal.js";
import { casePath, Core, orgPath } from "./core.js";
import { digest } from "./integrity.js";
import type { Files } from "./files.js";
import type { Statements } from "./statements.js";

const codeMinutes = 10, sessionMinutes = 15, codesPerDay = 3, triesPerCode = 5;
export type Concern = "MISSING" | "WRONG" | "OBJECT";

/**
 * A family member's own view, with no account and no charge. The only proof is a code sent to the phone the desk holds
 * for them, so it shows that person's own answers and counts for everyone else: never another heir's name or status.
 */
export class MyLand {
  constructor(readonly core: Core, private readonly files: Files, private readonly statements: Statements,
    private readonly keys: ContactKeys, private readonly telephony: TelephonyPort) {}

  private later(minutes: number) { return new Date(Date.parse(this.core.clock()) + minutes * 60_000).toISOString(); }

  /** The files a number may see. Protected heirs are left out: someone else may be holding the phone. */
  private async own(org: string, lookup: string) {
    const points = await this.core.store.list<ContactPoint>(orgPath(org) + "/contactVault", { filters: [["lookupHmac", "==", lookup]], limit: 50 });
    const found: { person: Person; record: CaseRecord }[] = [];
    for (const point of points.filter(row => row.counts && !row.blocked)) {
      const person = await this.core.store.get<Person>(casePath(org, point.caseId) + "/persons/" + point.personId);
      const record = await this.core.store.get<CaseRecord>(casePath(org, point.caseId));
      if (person && record && (!person.protected || person.duressAt) && record.stage !== "WITHDRAWN") found.push({ person, record });
    }
    return found;
  }

  /** The reply is the same whether or not the number is known, so the page cannot be used to find out who has a case. */
  async sendCode(org: string, phone: string) {
    const practice = this.core.config.mode === "EMULATOR";
    const speak = this.telephony.speakCode?.bind(this.telephony);
    if (!practice && !speak) throw block("CODE_CANNOT_BE_SENT");
    const number = normalizeNumber("MOBILE", phone);
    if (!number) throw block("INVALID_NUMBER");
    await this.core.served(org);
    const lookup = await this.keys.lookup(number);
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const hash = await this.keys.lookup("my-land-code:" + lookup + ":" + code);
    const known = await this.own(org, lookup);
    const allowed = await this.core.store.transaction(async tx => {
      const day = this.core.clock().slice(0, 10);
      const path = orgPath(org) + "/myLandCodes/" + lookup;
      const row = await tx.get<{ day: string; sent: number }>(path);
      const sent = row?.day === day ? row.sent : 0;
      if (sent >= codesPerDay) return false;
      tx.put(path, { id: lookup, day, sent: sent + 1, hash, expiresAt: this.later(codeMinutes), tries: 0 });
      return true;
    });
    if (allowed && known.length && speak) void speak(number, code).catch(() => console.error("The sign-in code could not be spoken"));
    return { ok: true, ...(practice && allowed && known.length ? { practiceCode: code } : {}) };
  }

  async open(org: string, phone: string, code: string) {
    const number = normalizeNumber("MOBILE", phone);
    if (!number) throw block("INVALID_NUMBER");
    const lookup = await this.keys.lookup(number);
    const hash = await this.keys.lookup("my-land-code:" + lookup + ":" + code);
    const good = await this.core.store.transaction(async tx => {
      const path = orgPath(org) + "/myLandCodes/" + lookup;
      const row = await tx.get<{ hash: string; expiresAt: string; tries: number }>(path);
      if (!row || row.expiresAt < this.core.clock() || row.tries >= triesPerCode) return false;
      // One right answer uses the code up.
      tx.put(path, row.hash === hash ? { ...row, hash: "", tries: triesPerCode } : { ...row, tries: row.tries + 1 });
      return row.hash === hash;
    });
    const files = good ? await this.own(org, lookup) : [];
    if (!files.length) throw new LiRAError(401, "CODE_NOT_ACCEPTED");
    const token = randomBytes(32).toString("hex");
    const id = await this.keys.lookup("my-land-session:" + token);
    await this.core.store.transaction(async tx => tx.put(orgPath(org) + "/myLandSessions/" + id, { id, lookup, expiresAt: this.later(sessionMinutes) }));
    return { token, files: await Promise.all(files.map(file => this.view(org, file.record, file.person))), disclaimer };
  }

  private async view(org: string, record: CaseRecord, person: Person) {
    const state = await this.files.state(this.core.store, org, record.id);
    const listed = state.people.filter(row => state.rules?.contactList.some(item => item.personId === row.id));
    const mine = state.statements.filter(row => row.personId === person.id).sort((a, b) => a.version - b.version).at(-1);
    const parcel = record.material.input.parcel;
    const at = (name: string) => this.core.store.get<Record<string, any>>(casePath(org, record.id) + "/v2/" + name); // eslint-disable-line @typescript-eslint/no-explicit-any
    const [spatial, profile, filing] = await Promise.all([at("spatial"), at("profile"), at("filing")]);
    const survey = spatial ? reconcile({ ...(spatial as unknown as Parameters<typeof reconcile>[0]), registry: profile?.landRegistryType ?? "BHOOMI_RTC" }) : null;
    return {
      // The family's own record in plain terms. No price and nothing about any other person.
      record: { ...(survey ? { acres: survey.legalGrossAcres, correctionNeeded: survey.requiresDurasti, sketchNeeded: survey.requiresPhodiOr11E } : {}),
        deadName: Boolean(profile?.deceasedUnmutated), boundaryDispute: Boolean(filing?.boundaryDispute), officeOrder: Boolean(filing?.tahsildarOrder), ...(filing?.bankReply ? { bankReply: filing.bankReply as string } : {}) },
      caseId: record.id, yourCode: person.displayToken,
      ...(parcel ? { village: parcel.village, surveyNumber: parcel.surveyNumber + "/" + parcel.hissaNumber } : {}),
      yourStatus: person.duressAt ? "PENDING_PRIVATE_CONFIRMATION" : person.contactStatus, ...(!person.duressAt && mine ? { yourAnswers: mine.answers.map(answer => ({ itemCode: answer.itemCode, value: answer.value })) } : {}),
      toBeTold: listed.length, told: listed.filter(row => !unreached(row)).length,
      // Codes of what is still open, with nobody's token or id attached.
      open: [...new Set(state.result.reasons.map(reason => reason.split(":")[0]!))],
      complete: state.result.state === "COMPLETE", frozen: state.freezes.some(freeze => !freeze.liftedAt),
    };
  }

  /** A family member can only raise a concern here, never confirm: the page can hold a file back but cannot push it through. */
  async raise(org: string, token: string, caseId: string, concern: Concern) {
    const id = await this.keys.lookup("my-land-session:" + token);
    const session = await this.core.store.get<{ lookup: string; expiresAt: string }>(orgPath(org) + "/myLandSessions/" + id);
    if (!session || session.expiresAt < this.core.clock()) throw new LiRAError(401, "CODE_NOT_ACCEPTED");
    const file = (await this.own(org, session.lookup)).find(row => row.record.id === caseId);
    if (!file) throw hidden();
    const value = concern === "MISSING" ? "MISSING_PERSON" as const : concern === "WRONG" ? "WRONG" as const : "DISPUTE" as const;
    await this.core.store.transaction(async tx => {
      const now = this.core.clock();
      const record = (await tx.get<CaseRecord>(casePath(org, caseId)))!;
      const person = (await tx.get<Person>(casePath(org, caseId) + "/persons/" + file.person.id))!;
      if (record.stage === "CLOSED") throw block("CASE_NOT_OPEN");
      const { statement, outcome } = await this.statements.record(tx, { org, caseId, person, channel: "SELF_SERVICE", contactRef: "self-" + this.core.ids(),
        answers: [{ itemCode: concern === "MISSING" ? "ANYONE_MISSING" : "ANYONE_WRONG", value, mode: "DTMF" }], identityTier: person.identityTier ?? "NONE", now });
      tx.put(casePath(org, caseId) + "/persons/" + person.id, { ...person, heardAt: person.heardAt ?? now, contactStatus: outcome.contactStatus, version: person.version + 1 });
      tx.put(casePath(org, caseId), { ...record, version: record.version + 1, updatedAt: now });
      const auditId = digest(["self", statement.id]).slice(0, 32);
      tx.create(orgPath(org) + "/audit/" + auditId, { id: auditId, kind: "CONCERN_RAISED_BY_HEIR", actor: "heir-self", occurredAt: now, caseId, target: person.id });
    });
    return { ok: true };
  }
}
