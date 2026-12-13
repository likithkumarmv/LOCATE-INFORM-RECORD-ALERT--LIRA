import { block, conflict, hidden } from "../../packages/contracts/errors.js";
import { statusAfterOptOut } from "../../packages/domain/invariants.js";
import { digest } from "./integrity.js";
import type { ContactPoint, Person, ProvenanceSource } from "../../packages/contracts/model.js";
import { counts, dncDays, normalizeNumber, reuseWindowDays } from "../../packages/domain/numberProvenance.js";
import type { ContactKeys } from "../../packages/domain/ports.js";
import { seesProtected } from "../../packages/domain/protected.js";
import type { Filter } from "../../packages/firebase/store.js";
import { casePath, Core, orgPath, type Context, type Scope, type WriteInput } from "./core.js";

export interface ContactInput { kind: "MOBILE" | "LANDLINE" | "WHATSAPP"; value: string; source: ProvenanceSource; byToken?: string }
type Dnc = { id: string; until: string; at: string };
const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString();
const vault = (org: string) => orgPath(org) + "/contactVault";
const personPath = (org: string, caseId: string, personId: string) => casePath(org, caseId) + "/persons/" + personId;

/** M2: the contact vault (kept apart from land data), number provenance, blocklists, opt-out and protected mode. */
export class Contacts {
  constructor(readonly core: Core, private readonly keys: ContactKeys) {}

  private async person(ctx: Context, caseId: string, personId: string) {
    const row = await ctx.tx.get<Person>(personPath(ctx.org, caseId, personId));
    if (!row) throw hidden();
    return row;
  }
  private bump(ctx: Context) {
    const record = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
    ctx.tx.put(casePath(ctx.org, record.id), record);
    return record;
  }
  private points(ctx: { tx: Context["tx"]; org: string }, filters: Filter[]) {
    return ctx.tx.list<ContactPoint>(vault(ctx.org), { filters, limit: 200 });
  }

  async add(scope: Scope, request: WriteInput, personId: string, input: ContactInput) {
    const normalized = normalizeNumber(input.kind, input.value);
    if (!normalized) throw block("INVALID_NUMBER");
    const lookupHmac = await this.keys.lookup(normalized);
    const sealed = await this.keys.seal(normalized);
    return this.core.write(scope, request, { roles: ["OPERATOR", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const row = await this.person(ctx, scope.id, personId);
      let byPersonId: string | undefined;
      if (input.byToken) {
        const people = await ctx.tx.list<Person>(casePath(ctx.org, scope.id) + "/persons", { filters: [["displayToken", "==", input.byToken]], limit: 1 });
        byPersonId = people[0]?.id;
        if (!byPersonId) throw block("UNKNOWN_SOURCE_PERSON");
        if (people[0]!.isApplicant && input.source !== "APPLICANT") throw block("APPLICANT_IS_NOT_INDEPENDENT");
      }
      if (input.source === "NON_APPLICANT_HEIR" && (!byPersonId || byPersonId === personId)) throw block("SOURCE_PERSON_REQUIRED");
      const sameNumber = await this.points(ctx, [["lookupHmac", "==", lookupHmac]]);
      const applicants = await ctx.tx.list<Person>(casePath(ctx.org, scope.id) + "/persons", { filters: [["isApplicant", "==", true]], limit: 1 });
      const fixed = await ctx.tx.get<{ reason: "OPERATOR_NUMBER" | "CENTRE_NUMBER" }>(orgPath(ctx.org) + "/blockedNumbers/" + lookupHmac);
      const dnc = await ctx.tx.get<Dnc>(orgPath(ctx.org) + "/dnc/" + lookupHmac);
      const applicantNumber = !row.isApplicant && sameNumber.some(point => point.caseId === scope.id && point.personId === applicants[0]?.id);
      const blockReason: ContactPoint["blockReason"] = dnc && dnc.until > ctx.now ? "DNC"
        : fixed ? fixed.reason : applicantNumber ? "APPLICANT_NUMBER" : undefined;
      // S17: a number already used in another case within 30 days needs a central reviewer.
      const recent = sameNumber.some(point => point.caseId !== scope.id && point.createdAt > addDays(ctx.now, -reuseWindowDays));
      if (recent && !blockReason && ctx.member.role !== "CENTRAL_REVIEWER") throw block("CENTRAL_REVIEW_REQUIRED");
      const provenance = { source: input.source, ...(byPersonId ? { byPersonId } : {}), at: ctx.now };
      const existing = sameNumber.find(point => point.caseId === scope.id && point.personId === personId);
      const id = existing?.id ?? this.core.ids();
      const merged = [...(existing?.provenance ?? []), provenance];
      const point: ContactPoint = {
        id, personId, caseId: scope.id, kind: input.kind,
        // A refused number is not kept at all (I12); blocked numbers keep no cipher either.
        cipher: blockReason ? "" : sealed, lookupHmac, provenance: merged,
        counts: !blockReason && counts(merged), blocked: Boolean(blockReason), ...(blockReason ? { blockReason } : {}),
        registeredForReadback: false, hint: blockReason ? "" : normalized.slice(-2), createdAt: existing?.createdAt ?? ctx.now,
      };
      // Families do share phones, so this is a question for two people rather than a refusal.
      const other = sameNumber.find(point_ => point_.caseId === scope.id && point_.personId !== personId);
      const flagId = other && !blockReason ? digest(["SHARED_NUMBER", [other.personId, personId].sort()]).slice(0, 24) : undefined;
      const flagPath = casePath(ctx.org, scope.id) + "/flags/" + flagId;
      if (flagId && !await ctx.tx.get(flagPath)) ctx.tx.create(flagPath, { id: flagId, kind: "SHARED_NUMBER", raisedBy: "RULES", persons: [other!.personId, personId], evidence: [], createdAt: ctx.now });
      ctx.tx.put(vault(ctx.org) + "/" + id, point);
      const flags = new Set(row.flags);
      if (point.counts) flags.delete("SINGLE_SOURCE_NUMBER"); else if (!blockReason) flags.add("SINGLE_SOURCE_NUMBER");
      ctx.tx.put(personPath(ctx.org, scope.id, personId), { ...row, flags: [...flags], version: row.version + 1 });
      const next = this.bump(ctx);
      this.core.audit(ctx, "CONTACT_POINT_RECORDED", personId);
      return { id, status: blockReason ? "CONTACT_BLOCKED_" + blockReason : point.counts ? "CONTACT_COUNTS" : "CONTACT_SINGLE_SOURCE", version: next.version };
    });
  }

  /** Staff see a masked hint, never the number (S11); a protected heir's numbers are invisible except to central staff (V8). */
  async list(scope: Scope, personId: string) {
    return this.core.read(scope, async (_row, reader, now, member) => {
      const row = await reader.get<Person>(personPath(scope.org, scope.id, personId));
      if (!row) throw hidden();
      if (row.protected && !seesProtected(member.role)) return { items: [], checkedAt: now };
      const points = await reader.list<ContactPoint>(vault(scope.org), { filters: [["personId", "==", personId]], limit: 50 });
      return { checkedAt: now, items: points.filter(point => point.caseId === scope.id).map(point => ({
        id: point.id, kind: point.kind, masked: point.hint ? "••••••••" + point.hint : "", sources: point.provenance.map(entry => entry.source),
        counts: point.counts, blocked: point.blocked, ...(point.blockReason ? { blockReason: point.blockReason } : {}) })) };
    }, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"]);
  }

  async protect(scope: Scope, request: WriteInput, personId: string) {
    return this.core.write(scope, request, { roles: ["SAFETY_LEAD", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const row = await this.person(ctx, scope.id, personId);
      if (row.protected) throw conflict("ALREADY_PROTECTED");
      // Protected heirs are met only through central staff; no pushed calls to a number others may have given.
      ctx.tx.put(personPath(ctx.org, scope.id, personId), { ...row, protected: true, channelPlan: "IN_PERSON_DAY0", version: row.version + 1 });
      const next = this.bump(ctx);
      this.core.audit(ctx, "PERSON_PROTECTED", personId);
      return { id: personId, status: "PROTECTED", version: next.version };
    });
  }

  /** I12/V10: opt-out blocks every number of this heir across all cases for 90 days and deletes the numbers. */
  async optOut(scope: Scope, request: WriteInput, personId: string) {
    return this.core.write(scope, request, { roles: ["OPERATOR", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const row = await this.person(ctx, scope.id, personId);
      // One desk operator must not be able to silence an heir who already said yes, and with it their right to take it back.
      if (row.contactStatus === "HEARD_CONFIRMED" && ctx.member.role !== "CENTRAL_REVIEWER") throw block("CENTRAL_REVIEW_REQUIRED");
      const until = addDays(ctx.now, dncDays);
      for (const point of (await this.points(ctx, [["personId", "==", personId]])).filter(point => point.caseId === scope.id)) {
        const path = orgPath(ctx.org) + "/dnc/" + point.lookupHmac;
        const current = await ctx.tx.get<Dnc>(path);
        ctx.tx.put(path, { id: point.lookupHmac, until: current && current.until > until ? current.until : until, at: ctx.now } satisfies Dnc);
        // Other cases holding this number are blocked too.
        for (const other of await this.points(ctx, [["lookupHmac", "==", point.lookupHmac]])) {
          ctx.tx.put(vault(ctx.org) + "/" + other.id, { ...other, cipher: "", hint: "", counts: false, blocked: true, blockReason: "DNC" });
        }
      }
      ctx.tx.put(personPath(ctx.org, scope.id, personId), { ...row, dnc: true, contactStatus: statusAfterOptOut(row), version: row.version + 1 });
      const next = this.bump(ctx);
      this.core.audit(ctx, "CONTACT_DECLINED", personId);
      return { id: personId, status: "DECLINED_CONTACT", version: next.version };
    });
  }
}
