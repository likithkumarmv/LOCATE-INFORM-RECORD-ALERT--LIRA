import { block, hidden } from "../../packages/contracts/errors.js";
import type { ContactPoint, ContactStatus, Member, Person, Sex } from "../../packages/contracts/model.js";
import { maskAadhaar } from "../../packages/evidence/redact.js";
import { casePath, Core, orgPath, type Identity, type WriteInput } from "./core.js";

export interface DsrInput { kind: "ACCESS" | "CORRECTION" | "ERASURE"; caseId: string; personId: string; note?: string }
export interface GrievanceInput { channel: "LINE" | "DESK"; category: "NO_CONTACT" | "WRONG_PERSON" | "OPERATOR_CONDUCT" | "FEE" | "DATA_RIGHTS" | "OTHER"; caseId?: string; note?: string }
interface Dsr { id: string; kind: DsrInput["kind"]; caseId: string; personId: string; state: "RECEIVED" | "COMPLETED"; receivedAt: string; dueBy: string; note?: string; resolution?: string; completedAt?: string }
const ninetyDays = 90 * 86_400_000; // R13: access, correction and erasure within 90 days
const central = ["CENTRAL_REVIEWER", "SAFETY_LEAD"] as const;
// S13 thresholds. shortcut: fixed values; make them programme settings once real volumes are known.
const casesPerNumber = 3, minPeople = 5, notReachedShare = 0.5;

/** M11: DPDP rights (R13), grievance intake, and aggregate metrics that carry no personal data. */
export class Privacy {
  constructor(readonly core: Core) {}

  private personPath(org: string, caseId: string, personId: string) { return casePath(org, caseId) + "/persons/" + personId; }

  /**
   * Erasure removes the heir's stored numbers and marks the person erased; the transparency-log leaf stays because it holds only a salted hash.
   * Access returns counts and states, never the numbers themselves. Correction waits for a reviewer to close it.
   */
  async open(identity: Identity, request: WriteInput, input: DsrInput) {
    return this.core.write(identity, request, { roles: [...central], case: input.caseId, open: false }, async ctx => {
      const person = await ctx.tx.get<Person>(this.personPath(ctx.org, input.caseId, input.personId));
      if (!person) throw hidden();
      const id = this.core.ids();
      const row: Dsr = { id, kind: input.kind, caseId: input.caseId, personId: input.personId, state: "RECEIVED", receivedAt: ctx.now,
        dueBy: new Date(Date.parse(ctx.now) + ninetyDays).toISOString(), ...(input.note ? { note: maskAadhaar(input.note) } : {}) };
      const points = await ctx.tx.list<ContactPoint & { dsrErased?: boolean }>(orgPath(ctx.org) + "/contactVault", { filters: [["personId", "==", input.personId]], limit: 50 });
      const frozen = input.kind === "ERASURE" && (await ctx.tx.list<{ liftedAt?: string }>(orgPath(ctx.org) + "/cases/" + input.caseId + "/freezes", { limit: 20 })).some(freeze => !freeze.liftedAt);
      const held = frozen || ["HEARD_DISPUTED", "OBJECTION_PENDING"].includes(person.contactStatus);
      if (input.kind === "ERASURE" && held) row.resolution = "LEGAL_HOLD";
      if (input.kind === "ERASURE" && !held) {
        // Erased must also mean not rung again: the number is refused if someone types it back in.
        for (const point of points.filter(point => point.lookupHmac)) ctx.tx.put(orgPath(ctx.org) + "/dnc/" + point.lookupHmac, { id: point.lookupHmac, until: new Date(Date.parse(ctx.now) + 90 * 86_400_000).toISOString(), at: ctx.now });
        for (const point of points.filter(point => point.caseId === input.caseId)) ctx.tx.remove(orgPath(ctx.org) + "/contactVault/" + point.id);
        ctx.tx.put(this.personPath(ctx.org, input.caseId, input.personId), { ...person, contactStatus: "DECLINED_CONTACT" as ContactStatus, erasedAt: ctx.now, version: person.version + 1 });
        row.state = "COMPLETED"; row.completedAt = ctx.now; row.resolution = "ERASED";
      }
      if (input.kind === "ACCESS") { row.state = "COMPLETED"; row.completedAt = ctx.now; row.resolution = "ACCESS_SUMMARY"; }
      ctx.tx.create(orgPath(ctx.org) + "/dsr/" + id, row);
      this.core.audit(ctx, "DSR_" + input.kind, id);
      return { id, status: "DSR_" + row.state, count: points.length };
    });
  }

  async close(identity: Identity, request: WriteInput, requestId: string, resolution: string) {
    return this.core.write(identity, request, { roles: [...central] }, async ctx => {
      const path = orgPath(ctx.org) + "/dsr/" + requestId;
      const row = await ctx.tx.get<Dsr>(path);
      if (!row) throw hidden();
      if (row.state === "COMPLETED") throw block("DSR_ALREADY_COMPLETED");
      ctx.tx.put(path, { ...row, state: "COMPLETED", resolution, completedAt: ctx.now });
      this.core.audit(ctx, "DSR_CLOSED", requestId);
      return { id: requestId, status: "DSR_COMPLETED" };
    });
  }

  /** A subject-access view: what is held, not the numbers. */
  async view(identity: Identity, requestId: string) {
    return this.core.store.transaction(async tx => {
      await this.core.member(tx, identity, [...central]);
      const row = await tx.get<Dsr>(orgPath(identity.org) + "/dsr/" + requestId);
      if (!row) throw hidden();
      const person = await tx.get<Person>(this.personPath(identity.org, row.caseId, row.personId));
      const points = await tx.list<ContactPoint>(orgPath(identity.org) + "/contactVault", { filters: [["personId", "==", row.personId]], limit: 50 });
      const held = row.kind === "ACCESS" && person ? { token: person.displayToken, relation: person.relationToDeceased, contactStatus: person.contactStatus,
        contactPointKinds: points.filter(point => point.caseId === row.caseId).map(point => point.kind), erased: Boolean(person.erasedAt) } : undefined;
      return { id: row.id, kind: row.kind, state: row.state, receivedAt: row.receivedAt, dueBy: row.dueBy, resolution: row.resolution ?? null, ...(held ? { held } : {}) };
    });
  }

  async grievance(identity: Identity, request: WriteInput, input: GrievanceInput) {
    return this.core.write(identity, request, { roles: ["OPERATOR", ...central] }, async ctx => {
      const id = this.core.ids();
      ctx.tx.create(orgPath(ctx.org) + "/grievances/" + id, { id, channel: input.channel, category: input.category, state: "OPEN", receivedAt: ctx.now, receivedBy: ctx.member.uid,
        ...(input.caseId ? { caseId: input.caseId } : {}), ...(input.note ? { note: maskAadhaar(input.note) } : {}) });
      this.core.audit(ctx, "GRIEVANCE_RECEIVED", id);
      return { id, status: "GRIEVANCE_OPEN" };
    });
  }

  /** S13: one number on many files, or an operator whose files leave many heirs not reached. Shows case ids and staff ids, never numbers. */
  async anomalies(identity: Identity) {
    return this.core.store.transaction(async tx => {
      await this.core.member(tx, identity, [...central, "ADMIN"]);
      const byNumber = new Map<string, Set<string>>();
      for (const point of await tx.list<ContactPoint>(orgPath(identity.org) + "/contactVault", { limit: 2000 })) {
        byNumber.set(point.lookupHmac, (byNumber.get(point.lookupHmac) ?? new Set()).add(point.caseId));
      }
      const operators = new Set((await tx.list<Member>(orgPath(identity.org) + "/members", { limit: 200 })).filter(row => row.role === "OPERATOR").map(row => row.uid));
      const load = new Map<string, { people: number; notReached: number }>();
      for (const kase of await tx.list<{ id: string; assigned: string[] }>(orgPath(identity.org) + "/cases", { limit: 500 })) {
        const staff = kase.assigned.filter(uid => operators.has(uid));
        if (!staff.length) continue;
        for (const person of await tx.list<Person>(casePath(identity.org, kase.id) + "/persons", { limit: 200 })) {
          if (person.isApplicant) continue;
          for (const uid of staff) {
            const row = load.get(uid) ?? { people: 0, notReached: 0 };
            load.set(uid, { people: row.people + 1, notReached: row.notReached + (person.contactStatus === "NOT_REACHED_NOT_INFORMED" ? 1 : 0) });
          }
        }
      }
      return {
        sharedNumbers: [...byNumber.values()].filter(cases => cases.size >= casesPerNumber).map(cases => ({ caseIds: [...cases].sort() })),
        operators: [...load].filter(([, row]) => row.people >= minPeople && row.notReached / row.people >= notReachedShare).map(([uid, row]) => ({ uid, ...row })),
      };
    });
  }

  /** Reach rates by sex, not-reached rate and complaint counts. Numbers only: no names, tokens, numbers or case ids. */
  async metrics(identity: Identity) {
    return this.core.store.transaction(async tx => {
      await this.core.member(tx, identity, [...central, "ADMIN"]);
      const bySex: Record<Sex, { people: number; reached: number }> = { F: { people: 0, reached: 0 }, M: { people: 0, reached: 0 }, OTHER: { people: 0, reached: 0 }, UNKNOWN: { people: 0, reached: 0 } };
      let notReached = 0, total = 0;
      for (const kase of await tx.list<{ id: string }>(orgPath(identity.org) + "/cases", { limit: 500 })) {
        for (const person of await tx.list<Person>(casePath(identity.org, kase.id) + "/persons", { limit: 200 })) {
          if (person.isApplicant) continue;
          total++; bySex[person.sexReported].people++;
          if (["HEARD_CONFIRMED", "HEARD_DISPUTED", "HEARD_NOT_CONFIRMED", "OBJECTION_PENDING"].includes(person.contactStatus)) bySex[person.sexReported].reached++;
          if (person.contactStatus === "NOT_REACHED_NOT_INFORMED") notReached++;
        }
      }
      const grievances = await tx.list<{ state: string; category: string }>(orgPath(identity.org) + "/grievances", { limit: 500 });
      const rate = (a: number, b: number) => b ? Math.round(a * 10_000 / b) / 100 : null;
      const complaints: Record<string, number> = {};
      for (const row of grievances) complaints[row.category] = (complaints[row.category] ?? 0) + 1;
      return { heirsListed: total, notReachedPercent: rate(notReached, total),
        reachBySex: Object.fromEntries(Object.entries(bySex).map(([sex, v]) => [sex, { people: v.people, reachedPercent: rate(v.reached, v.people) }])),
        grievancesOpen: grievances.filter(row => row.state === "OPEN").length, complaintsByCategory: complaints };
    });
  }
}
