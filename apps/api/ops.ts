import { realData } from "./config.js";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { block, conflict, deny, hidden } from "../../packages/contracts/errors.js";
import { goals, locales, type CaseInput, type CaseRecord, type Member, type Pack, type Role } from "../../packages/contracts/model.js";
import { ageDays, dateIsReal, day } from "../../packages/domain/policy.js";
import { casePath, Core, orgPath, packPath, receipt, type Audit, type Identity, type PageInput, type Scope, type WriteInput } from "./core.js";
import { digest, withoutStorage } from "./integrity.js";
import type { Outreach } from "./outreach.js";

interface StagedPack extends Omit<Pack, "reviewer"> { state: "STAGED" }
type PackInput = Omit<StagedPack, "publisher" | "state" | "synthetic" | "checkedOn">;
interface RetentionRun { id: string; caseId: string; actor: string; version: number; mode: "DRY_RUN"; createdAt: string; noticed?: boolean }
interface RetentionGate { id: string; caseId: string; planId: string; actor: string; startedAt: string; state: "PURGING" | "PURGED" }
const children = ["sources", "facts", "findings", "comparables", "revisions", "valuations", "proposals",
  "approvals", "packets", "events", "modelBudgets",
  // v2: people, what they said and how they were contacted. Every document here carries its own `id`.
  "persons", "statements", "attempts", "flags", "freezes", "referrals", "consents", "aiSuggestions", "officialAlerts", "sellChecks", "deathClaims", "alternateRequests", "stateWorkflowChecks"];
const byCase = ["jobs", "runs", "sandboxInbox", "sandboxReceipts", "idempotency", "backupExports", "retentionRuns", "contactVault", "watches", "alertOutbox", "receipts"];
// Kept on purpose: the log leaves (salted hashes), DNC list, payments and ledger, grievances and data-rights requests.
const evidenceDays = 3 * 365; // R13: notice evidence until mutation certified + 3 years
const noticeMs = 48 * 3_600_000; // R13: heirs are told 48 hours before deletion
const retentionRoles: Role[] = ["ADMIN"];

export class Ops {
  constructor(readonly core: Core, private readonly outreach: Outreach, private readonly backupSecret?: string) {}

  async me(identity: Identity) {
    const member = await this.core.member(this.core.store, identity);
    const capabilities: Record<Role, string[]> = {
      OPERATOR: ["CASE_INTAKE", "ASSIGNED_CASES", "SOURCE_INTAKE", "PROPOSE_ADVISORY"],
      REVIEWER: ["ASSIGNED_CASES", "REVIEW_SOURCE", "REVIEW_PROPOSAL", "ISSUE_APPROVED_ADVISORY"],
      ADMIN: ["MEMBER_STATUS", "CASE_ASSIGNMENT", "GOVERNED_RETENTION", "AUDIT"],
      PACK_PUBLISHER: ["STAGE_PACK"], PACK_REVIEWER: ["PUBLISH_PACK"],
      MOCK_RECEIVER: ["SANDBOX_PULL", "SANDBOX_ACK"],
      CENTRAL_REVIEWER: ["ASSIGNED_CASES", "SECOND_HUMAN_APPROVAL", "SPOKEN_REVIEW", "PROTECTED_VIEW", "EVIDENCE_PACK"],
      SAFETY_LEAD: ["PROTECT_PERSON", "FREEZE_CASE", "PROTECTED_VIEW"],
      DLSA_PARTNER: ["FREEZE_CASE", "REFERRAL_READ"],
      WITNESS: ["TREE_HEAD_WITNESS"],
    };
    return { uid: member.uid, role: member.role, capabilities: capabilities[member.role] };
  }

  async updateMember(identity: Identity, request: WriteInput, uid: string, input: { active: boolean; role?: Role }) {
    if (uid === identity.uid) throw deny();
    return this.core.write(identity, request, { roles: ["ADMIN"] }, async ctx => {
      const path = ctx.base + "/members/" + uid;
      const known = await ctx.tx.get<Member>(path);
      if (input.role === "ADMIN" || known?.role === "ADMIN") throw deny();
      if (!known && (!input.role || !input.active)) throw hidden();
      if (!known && this.core.config.mode === "HOSTED_FIXTURE") throw block("HOSTED_ENROLLMENT_DISABLED");
      const row: Member = { uid, role: input.role ?? known!.role, active: input.active };
      ctx.tx.put(path, { ...row, updatedAt: ctx.now, updatedBy: identity.uid });
      this.core.audit(ctx, input.active ? "MEMBER_SCOPE_UPDATED" : "MEMBER_REVOKED", uid);
      return { id: uid, status: row.active ? "ACTIVE" : "REVOKED" };
    });
  }

  async stagePack(identity: Identity, request: WriteInput, input: PackInput) {
    return this.core.write(identity, request, { roles: ["PACK_PUBLISHER"] }, async ctx => {
      if (!dateIsReal(input.validFrom) || !dateIsReal(input.validUntil) || input.validUntil < input.validFrom || input.validUntil < day(ctx.now) ||
        input.lender && (!dateIsReal(input.lender.validUntil) || input.lender.validUntil > input.validUntil || input.lender.validUntil < input.validFrom) ||
        input.fee && (!dateIsReal(input.fee.checkedOn) || input.fee.checkedOn > day(ctx.now))) throw block("INVALID_PACK_DATES");
      if (this.core.config.mode === "HOSTED_FIXTURE") throw block("SERVER_OWNED_PACKS_ONLY");
      const path = packPath(ctx.org, input.locality);
      const candidates = path + "/staging/" + input.version;
      if (await ctx.tx.get(candidates) || await ctx.tx.get(path + "/versions/" + input.version)) throw conflict("PACK_VERSION_EXISTS");
      const pack: StagedPack = { ...input, publisher: identity.uid, checkedOn: day(ctx.now), state: "STAGED",
        synthetic: !realData(this.core.config.mode) };
      ctx.tx.create(candidates, pack);
      this.core.audit(ctx, "PACK_STAGED", input.version);
      return { id: input.version, status: "STAGED", digest: digest(pack) };
    });
  }

  async publish(identity: Identity, request: WriteInput, locality: string, version: string, fingerprint: string) {
    return this.core.write(identity, request, { roles: ["PACK_REVIEWER"] }, async ctx => {
      const path = packPath(ctx.org, locality);
      const staging = await ctx.tx.get<StagedPack>(path + "/staging/" + version);
      if (!staging) throw hidden();
      if (staging.publisher === identity.uid) throw deny();
      await this.core.member(ctx.tx, { org: ctx.org, uid: staging.publisher }, ["PACK_PUBLISHER"]);
      if (digest(withoutStorage(staging)) !== fingerprint) throw conflict("PACK_DIGEST_MISMATCH");
      if (staging.validUntil < day(ctx.now)) throw block("PACK_EXPIRED");
      if (staging.validFrom > day(ctx.now)) throw block("PACK_NOT_EFFECTIVE_YET");
      if (await ctx.tx.get(path + "/versions/" + version)) throw conflict("PACK_VERSION_EXISTS");
      const { state, ...data } = withoutStorage(staging);
      void state;
      const pack: Pack = { ...data, reviewer: identity.uid, checkedOn: day(ctx.now) };
      ctx.tx.create(path + "/versions/" + version, pack);
      ctx.tx.put(path, { id: locality, version, updatedAt: ctx.now });
      this.core.audit(ctx, "PACK_PUBLISHED", version);
      return { id: version, status: "PUBLISHED", digest: digest(pack) };
    });
  }

  async packs(identity: Identity, input: PageInput) {
    const member = await this.core.member(this.core.store, identity, ["ADMIN", "PACK_PUBLISHER", "PACK_REVIEWER"]);
    const page = await this.core.page<{ id: string; version: string }>(this.core.store, orgPath(identity.org) + "/packs",
      input, digest([identity.org, member.uid, "packs"]), this.core.clock());
    return { items: page.rows, cursor: page.cursor, readyAt: page.readyAt };
  }

  async packDraft(identity: Identity, locality: string, version: string) {
    await this.core.member(this.core.store, identity, ["PACK_PUBLISHER", "PACK_REVIEWER"]);
    const staged = await this.core.store.get<StagedPack>(packPath(identity.org, locality) + "/staging/" + version);
    if (!staged) throw hidden();
    return { draft: withoutStorage(staged), digest: digest(withoutStorage(staged)) };
  }

  async audit(identity: Identity, input: PageInput & { caseId?: string }) {
    await this.core.member(this.core.store, identity, ["ADMIN"]);
    const page = await this.core.page<Audit>(this.core.store, orgPath(identity.org) + "/audit", input,
      digest([identity.org, identity.uid, "audit", input.caseId ?? null]), this.core.clock(),
      input.caseId ? [["caseId", "==", input.caseId]] : undefined);
    return { items: page.rows, cursor: page.cursor, readyAt: page.readyAt };
  }

  async hold(scope: Scope, request: WriteInput, hold: boolean) {
    return this.core.write(scope, request, { roles: retentionRoles, assigned: false, case: scope.id, match: true }, async ctx => {
      const row = ctx.record!;
      const tombstone = await ctx.tx.get<RetentionGate>(ctx.base + "/tombstones/" + scope.id);
      if (tombstone) throw block("RETENTION_IN_PROGRESS");
      const next = { ...row, legalHold: hold, version: row.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, hold ? "LEGAL_HOLD_SET" : "LEGAL_HOLD_RELEASED");
      return receipt(next);
    });
  }

  private policy() {
    const desk = this.core.config.desk;
    // R13: with real data, logs are kept at least a year whatever the desk file says.
    return { working: desk?.retainWorkingDays ?? 30, audit: Math.max(desk?.retainAuditDays ?? 90, realData(this.core.config.mode) ? 365 : 0) };
  }

  async retention(identity: Identity, request: WriteInput, input: { caseId: string; mode: "DRY_RUN" | "EXECUTE"; planId?: string }) {
    if (this.core.config.mode === "HOSTED_FIXTURE") throw block("HOSTED_RETENTION_DISABLED");
    const path = casePath(identity.org, input.caseId);
    let sends: (() => Promise<void>)[] = [];
    const result = await this.core.write(identity, request, { roles: retentionRoles }, async ctx => {
      sends = [];
      if (input.mode === "EXECUTE" && !input.planId) throw block("RETENTION_DRY_RUN_REQUIRED");
      const scope = { ...ctx, id: input.caseId };
      const gate = await ctx.tx.get<RetentionGate>(ctx.base + "/tombstones/" + input.caseId);
      if (gate) {
        if (input.mode === "EXECUTE" && gate.planId === input.planId) return { id: gate.id, status: gate.state };
        throw block("CASE_ALREADY_QUARANTINED");
      }
      const row = await ctx.tx.get<CaseRecord>(path);
      if (!row) throw hidden();
      if (row.legalHold || !row.closedAt || !["CLOSED", "WITHDRAWN"].includes(row.stage)) throw block("CASE_HELD_OR_OPEN");
      if (ageDays(row.closedAt, ctx.now) < this.policy().working) throw block("RETENTION_NOT_DUE");
      const some = async (name: string) => (await ctx.tx.list(path + "/" + name, { limit: 1 })).length > 0;
      const certified = row.mutationCertifiedAt;
      // shortcut: a file with contact attempts but no recorded mutation outcome is kept until one is entered.
      if ((await some("statements") || await some("attempts")) && (!certified || ageDays(certified, ctx.now) < evidenceDays)) throw block("NOTICE_EVIDENCE_RETAINED");
      const heirs = await some("persons");
      const id = this.core.ids();
      if (input.mode === "DRY_RUN") {
        const told = heirs ? await this.outreach.notifyAll(ctx.tx, ctx.org, input.caseId, "RETENTION_NOTICE_KN", {}, ctx.now) : undefined;
        sends = told?.sends ?? [];
        ctx.tx.create(ctx.base + "/retentionRuns/" + id, { id, caseId: input.caseId, actor: identity.uid,
          version: row.version, mode: "DRY_RUN", createdAt: ctx.now, ...(told ? { noticed: true } : {}) } satisfies RetentionRun);
        this.core.audit(scope, "RETENTION_DRY_RUN", id);
        return { id, status: "DRY_RUN", ...(told ? { count: Object.keys(told.channels).length } : {}) };
      }
      const plan = await ctx.tx.get<RetentionRun>(ctx.base + "/retentionRuns/" + input.planId);
      // With heirs on file the plan doubles as their notice, so it must be 48 hours old; it lapses after a week.
      if (!plan || plan.mode !== "DRY_RUN" || plan.caseId !== input.caseId || plan.version !== row.version || heirs && !plan.noticed ||
        ageDays(plan.createdAt, ctx.now) > (heirs ? 7 : 1)) throw block("RETENTION_DRY_RUN_REQUIRED");
      if (heirs && Date.parse(ctx.now) - Date.parse(plan.createdAt) < noticeMs) throw block("RETENTION_NOTICE_PERIOD");
      ctx.tx.create(ctx.base + "/tombstones/" + input.caseId, { id, caseId: input.caseId, planId: plan.id,
        actor: identity.uid, startedAt: ctx.now, state: "PURGING" } satisfies RetentionGate);
      ctx.tx.put(path, { ...withoutStorage(row), stage: "WITHDRAWN", assigned: [], version: row.version + 1, updatedAt: ctx.now });
      this.core.audit(scope, "RETENTION_QUARANTINED", id);
      return { id, status: "PURGING" };
    });
    for (const send of sends) await send();
    if (result.status !== "PURGING") return result;
    const base = orgPath(identity.org);
    const tombstone = base + "/tombstones/" + input.caseId;
    // Each batch is independently retryable. A replay resumes from the first outstanding document.
    for (const [collection, scoped] of [...children.map(name => [path + "/" + name, false] as const),
      ...byCase.map(name => [base + "/" + name, true] as const), ["attemptTokens", true] as const]) {
      let previous: string | undefined;
      while (await this.core.store.transaction(async tx => {
        await this.core.member(tx, identity, retentionRoles);
        const gate = await tx.get<RetentionGate>(tombstone);
        if (!gate || gate.state !== "PURGING") return 0;
        const rows = await tx.list<{ id: string }>(collection,
          { limit: 80, ...(scoped ? { filters: [["caseId", "==", input.caseId]] } : {}) });
        // A document whose `id` is not its key would be listed forever; stop instead of spinning.
        if (rows.length && rows[0]!.id === previous) throw block("RETENTION_STUCK");
        previous = rows[0]?.id;
        for (const row of rows) tx.remove(collection + "/" + row.id);
        return rows.length;
      })) { /* drain the bounded batch */ }
    }
    return this.core.store.transaction(async tx => {
      const member = await this.core.member(tx, identity, retentionRoles);
      const gate = await tx.get<RetentionGate>(tombstone);
      if (gate?.state === "PURGING") {
        tx.remove(path + "/heirs/family"); // these two are keyed by name, not by their `id` field
        tx.remove(path + "/heirs/rules");
        tx.remove(path);
        tx.remove("publicIndex/" + digest([identity.org, input.caseId]).slice(0, 24));
        tx.put(tombstone, { id: gate.id, planId: gate.planId, state: "PURGED", completedAt: this.core.clock() });
        this.core.audit({ tx, member, org: identity.org, base, now: this.core.clock() }, "RETENTION_PURGED", result.id);
      }
      return { ...result, status: "PURGED" };
    });
  }

  async pruneAudit(identity: Identity, request: WriteInput, mode: "DRY_RUN" | "EXECUTE", planId?: string) {
    if (this.core.config.mode === "HOSTED_FIXTURE") throw block("HOSTED_RETENTION_DISABLED");
    return this.core.write(identity, request, { roles: retentionRoles }, async ctx => {
      const window = this.policy().audit;
      if (mode === "EXECUTE") {
        if (!planId) throw block("RETENTION_DRY_RUN_REQUIRED");
        const plan = await ctx.tx.get<{ createdAt: string; type: string }>(ctx.base + "/retentionRuns/" + planId);
        if (plan?.type !== "AUDIT" || ageDays(plan.createdAt, ctx.now) > 1) throw block("RETENTION_DRY_RUN_REQUIRED");
      }
      const rows = await ctx.tx.list<Audit>(ctx.base + "/audit", { limit: 80, order: "occurredAt" });
      const eligible: Audit[] = [];
      for (const row of rows) {
        if (ageDays(row.occurredAt, ctx.now) < window) break;
        const record = row.caseId ? await ctx.tx.get<CaseRecord>(casePath(identity.org, row.caseId)) : undefined;
        if (!record?.legalHold) eligible.push(row);
      }
      const id = this.core.ids();
      if (mode === "EXECUTE") for (const row of eligible) ctx.tx.remove(ctx.base + "/audit/" + row.id);
      else ctx.tx.create(ctx.base + "/retentionRuns/" + id, { id, type: "AUDIT", createdAt: ctx.now });
      this.core.audit(ctx, mode === "EXECUTE" ? "AUDIT_RETENTION_EXECUTED" : "AUDIT_RETENTION_DRY_RUN", id);
      return { id, status: mode === "EXECUTE" ? "AUDIT_PURGED_BATCH" : "DRY_RUN", count: eligible.length };
    });
  }

  private backupKey() {
    if (this.core.config.mode === "HOSTED_FIXTURE") throw block("HOSTED_BACKUP_DISABLED");
    const secret = this.backupSecret ?? (this.core.config.mode === "EMULATOR" ? this.core.config.cursorSecret : "");
    if (Buffer.byteLength(secret) < 32) throw block("BACKUP_CUSTODY_UNAVAILABLE");
    return createHash("sha256").update("lira-scoped-backup-v1\0" + secret).digest();
  }

  async backup(identity: Identity, request: WriteInput, caseId: string) {
    const key = this.backupKey();
    const result = await this.core.write(identity, request, { roles: retentionRoles, case: caseId, assigned: false }, async ctx => {
      const row = ctx.record!;
      if (row.stage !== "CLOSED" || row.legalHold || await ctx.tx.get(ctx.base + "/tombstones/" + caseId)) throw block("CLOSED_REVIEW_REQUIRED");
      const id = this.core.ids();
      const data = { id, org: identity.org, caseId, at: ctx.now,
        goal: row.material.input.goal, locale: row.material.input.locale, locality: row.material.input.locality };
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, nonce);
      const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
      const capsule = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
      ctx.tx.create(ctx.base + "/backupExports/" + id, { id, caseId, capsule, expiresAt: new Date(Date.parse(ctx.now) + 86_400_000).toISOString() });
      this.core.audit(ctx, "MINIMIZED_BACKUP_EXPORTED", id);
      return { id, status: "MINIMIZED_BACKUP" };
    });
    const exportRow = await this.core.store.transaction(async tx => {
      const member = await this.core.member(tx, identity, retentionRoles);
      const record = await this.core.scoped(tx, { ...identity, id: caseId }, member, false);
      if (record.stage !== "CLOSED" || record.legalHold) throw block("CLOSED_REVIEW_REQUIRED");
      return tx.get<{ capsule: string; expiresAt: string }>(orgPath(identity.org) + "/backupExports/" + result.id);
    });
    if (!exportRow || exportRow.expiresAt <= this.core.clock()) throw hidden();
    return { ...result, capsule: exportRow.capsule, expiresAt: exportRow.expiresAt };
  }

  async restore(identity: Identity, request: WriteInput, caseId: string, capsule: string) {
    const key = this.backupKey();
    let restored: Pick<CaseInput, "goal" | "locale" | "locality"> & { org: string; caseId: string; id: string };
    try {
      const bytes = Buffer.from(capsule, "base64url");
      const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
      decipher.setAuthTag(bytes.subarray(12, 28));
      restored = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
      if (restored.org !== identity.org || restored.caseId !== caseId || !goals.includes(restored.goal) || !locales.includes(restored.locale)) throw new Error();
    } catch { throw block("INVALID_BACKUP_SCOPE"); }
    return this.core.write(identity, request, { roles: retentionRoles, case: caseId, assigned: false, match: true }, async ctx => {
      const row = ctx.record!;
      if (row.stage !== "CLOSED" || row.legalHold || await ctx.tx.get(ctx.base + "/tombstones/" + caseId) ||
        restored.locality !== row.material.input.locality) throw block("RESTORE_CASE_UNAVAILABLE");
      const pack = await this.core.pack(ctx.tx, identity.org, restored.locality, ctx.now);
      const input = { ...row.material.input, goal: restored.goal, locale: restored.locale };
      const next = this.core.revise(ctx, row, { ...row.material, input, valuationId: null }, pack, "CLOSED");
      this.core.audit(ctx, "MINIMIZED_METADATA_RESTORED", restored.id);
      return receipt(next, "METADATA_RESTORED");
    });
  }
}

