import { block, conflict, deny, hidden } from "../../packages/contracts/errors.js";
import { approvalReasons, rejectionReasons, type Approval, type CaseRecord, type DecisionReason, type Locale, type Pack, type Proposal,
  type ProposalInput, type SandboxReceipt, type SandboxTask, type Valuation } from "../../packages/contracts/model.js";
import { packetProjection } from "../../packages/domain/explain.js";
import { checklist, questionFor } from "../../packages/domain/policy.js";
import { rangeCurrent } from "../../packages/domain/valuation.js";
import { borrowFirstStep } from "../../packages/domain/borrow.js";
import type { Reader } from "../../packages/firebase/store.js";
import type { Printer } from "../../packages/reporting/print.js";
import { words } from "../../packs/karnataka.js";
import { casePath, Core, orgPath, pathFor, type Context, type Identity, type PageInput, type Scope, type WriteInput } from "./core.js";
import { digest, withoutStorage } from "./integrity.js";
import { evidenceBinding } from "./evidenceBinding.js";

type Projection = ReturnType<typeof packetProjection>;
interface StoredProposal extends Proposal { projection?: Projection; evidenceBinding?: string }
interface Packet { id: string; contentHash: string; projection: Projection; approvalId: string; issuedAt: string; localReceipt: { kind: "LOCAL_DESK_RECEIPT"; issuedAt: string; recordId: string; locale: Locale; label: string } }
type HandoffContext = Pick<Context, "org" | "now" | "record"> & { tx: Reader };

function packetIntact(packet: Packet, id: string) {
  const { projection, issuedAt, localReceipt } = packet;
  return packet.id === id && packet.approvalId === id && !!projection &&
    packet.contentHash === digest({ projection, issuedAt }) &&
    localReceipt?.kind === "LOCAL_DESK_RECEIPT" && localReceipt.recordId === id &&
    localReceipt.issuedAt === issuedAt && localReceipt.locale === projection.locale;
}

export const expectedReceipt = (actionId: string) => "sandbox-" + digest(["sandbox-receipt-v1", actionId]).slice(0, 40);
type StoredSandboxReceipt = SandboxReceipt & { caseId?: string };
function receiptMatches(receipt: StoredSandboxReceipt | undefined, task: SandboxTask): receipt is StoredSandboxReceipt {
  return receipt?.kind === "SANDBOX_ACKNOWLEDGEMENT" && receipt.environment === "SANDBOX" &&
    receipt.actionId === task.actionId && receipt.receiptKey === expectedReceipt(task.actionId) &&
    (receipt.caseId === undefined || receipt.caseId === task.caseId);
}
const receiverView = (task: SandboxTask) => ({
  actionId: task.actionId, questionCode: task.questionCode, locality: task.locality, packVersion: task.packVersion,
  expiresAt: task.expiresAt, environment: task.environment, status: task.state,
});
const receiptView = (row: SandboxReceipt) => ({
  kind: row.kind, actionId: row.actionId, receiptKey: row.receiptKey, receivedAt: row.receivedAt, environment: row.environment,
});

export class Effects {
  constructor(readonly core: Core, readonly printer: Printer) {}

  private async freshPack(reader: Reader, org: string, row: CaseRecord, now: string) {
    const pack = await this.core.pack(reader, org, row.material.input.locality, now);
    if (!pack || pack.version !== row.material.packVersion) throw block("CURRENT_PACK_REQUIRED");
    return pack;
  }
  private valuationReleasable(valuation: Valuation | null | undefined, row: CaseRecord, pack: Pack, now: string) {
    return valuation?.status !== "RANGE" || (this.core.config.numeric && rangeCurrent(valuation, row.material, pack, row.revision, now));
  }
  private allowed(row: CaseRecord, pack: Pack, proposal: ProposalInput, now: string) {
    this.core.openCase(row);
    if (!pack.allowedActions.includes(proposal.kind) || proposal.questionCode !== questionFor[row.material.input.goal]) throw block("ACTION_SCOPE_MISMATCH");
    const plan = checklist(row.material, pack, now);
    if (proposal.kind === "SANDBOX_QUESTION") {
      if (!this.core.config.sandbox || !pack.synthetic || row.material.input.purpose !== "ADVICE_AND_SANDBOX" ||
        proposal.audience !== "MOCK_OFFICE") throw block("SANDBOX_SCOPE_UNAVAILABLE");
      if (plan.readiness === "REVIEW_REQUIRED" || plan.items.some(item => item.state === "STALE")) throw block("SOURCE_REVIEW_REQUIRED");
    } else if (!this.core.config.reports || proposal.audience === "MOCK_OFFICE") throw block("PACKET_RELEASE_UNAVAILABLE");
  }
  private async principals(reader: Reader, org: string, row: CaseRecord, proposal: Proposal, reviewer?: string) {
    const proposer = await this.core.member(reader, { org, uid: proposal.proposer }, ["OPERATOR"]);
    if (!row.assigned.includes(proposer.uid)) throw block("PROPOSER_SCOPE_REVOKED");
    if (reviewer) {
      const member = await this.core.member(reader, { org, uid: reviewer }, ["REVIEWER"]);
      if (reviewer === proposer.uid || !row.assigned.includes(member.uid)) throw block("REVIEWER_SCOPE_REVOKED");
    }
  }
  private async validate(ctx: HandoffContext, proposal: StoredProposal, reviewer?: string) {
    const row = ctx.record!;
    if (proposal.expiresAt <= ctx.now) throw block("APPROVAL_EXPIRED");
    if (proposal.caseId !== row.id || proposal.revision !== row.revision ||
      proposal.purpose !== row.material.input.purpose || proposal.locality !== row.material.input.locality) throw block("APPROVAL_REVISION_STALE");
    if (!proposal.evidenceBinding || proposal.evidenceBinding !== await evidenceBinding(ctx.tx, ctx.org, row)) throw block("APPROVAL_EVIDENCE_STALE");
    const pack = await this.freshPack(ctx.tx, ctx.org, row, ctx.now);
    if (pack.version !== proposal.packVersion) throw block("APPROVAL_PACK_STALE");
    this.allowed(row, pack, proposal, ctx.now);
    if (!this.valuationReleasable(proposal.projection?.valuation, row, pack, ctx.now)) throw block("VALUATION_RECHECK_REQUIRED");
    await this.principals(ctx.tx, ctx.org, row, proposal, reviewer);
  }

  async propose(scope: Scope, request: WriteInput, input: ProposalInput) {
    return this.core.write(scope, request, { case: scope.id, roles: ["OPERATOR"], open: true, match: true }, async ctx => {
      const row = ctx.record!;
      const pack = await this.freshPack(ctx.tx, ctx.org, row, ctx.now);
      this.allowed(row, pack, input, ctx.now);
      const id = this.core.ids();
      let projection: Projection | undefined;
      if (input.kind === "ISSUE_PACKET") {
        // T69: a small farm loan is collateral-free; no land packet is made for it.
        if (borrowFirstStep(row.material.input).skipPacket) throw block("NO_LAND_PACKET_NEEDED");
        const help = this.core.help();
        const valuation = row.material.valuationId ? await ctx.tx.get<Valuation>(pathFor(ctx) + "/valuations/" + row.material.valuationId) : undefined;
        const currentValue = valuation && valuation.reviewedRevision === row.revision &&
          this.valuationReleasable(valuation, row, pack, ctx.now) ? withoutStorage(valuation) : undefined;
        projection = packetProjection(row, pack, help, ctx.now, input.audience as Projection["audience"], currentValue, pack.synthetic);
      }
      const data = { id, evidenceBinding: await evidenceBinding(ctx.tx, ctx.org, row), caseId: row.id, revision: row.revision, packVersion: pack.version, proposer: scope.uid,
        kind: input.kind, audience: input.audience, questionCode: input.questionCode,
        purpose: row.material.input.purpose, locality: row.material.input.locality, createdAt: ctx.now,
        expiresAt: new Date(Date.parse(ctx.now) + (input.expiresMinutes ?? 60) * 60_000).toISOString(),
        ...(projection ? { projection } : {}) };
      const proposal: StoredProposal = { ...data, digest: digest(data) };
      ctx.tx.create(pathFor(ctx) + "/proposals/" + id, proposal);
      ctx.tx.put(pathFor(ctx), { ...row, stage: "APPROVAL_PENDING", version: row.version + 1, updatedAt: ctx.now });
      this.core.audit(ctx, "PROPOSAL_STAGED", id);
      return { id, status: "PROPOSED", digest: proposal.digest, version: row.version + 1, revision: row.revision };
    });
  }

  async proposal(scope: Scope, id: string) {
    return this.core.read(scope, async (_row, tx, _now, member) => {
      const result = await tx.get<StoredProposal>(casePath(scope.org, scope.id) + "/proposals/" + id);
      if (!result) throw hidden();
      if (result.projection?.audience === "STAFF_REVIEW" && member.role !== "REVIEWER") {
        const { projection: _projection, ...metadata } = withoutStorage(result);
        void _projection;
        return metadata;
      }
      return withoutStorage(result);
    });
  }

  async records(scope: Scope, input: PageInput) {
    return this.core.read(scope, async (row, tx, now, member) => {
      const path = casePath(scope.org, scope.id);
      const page = await this.core.page<StoredProposal>(tx, path + "/proposals", input,
        digest([scope.org, scope.id, scope.uid, member.role, "case-records"]), now, undefined, "createdAt", proposal => proposal.createdAt);
      const pack = page.rows.length ? await this.core.pack(tx, scope.org, row.material.input.locality, now) : undefined;
      const fingerprint = page.rows.length ? await evidenceBinding(tx, scope.org, row) : undefined;
      const items = await Promise.all(page.rows.map(async proposal => {
        const approval = await tx.get<Approval>(path + "/approvals/" + proposal.id);
        const historical = row.revision !== proposal.revision || !proposal.evidenceBinding || proposal.evidenceBinding !== fingerprint;
        const metadata = { id: proposal.id, kind: proposal.kind, audience: proposal.audience, revision: proposal.revision,
          historical, createdAt: proposal.createdAt, expiresAt: proposal.expiresAt, decision: approval?.decision ?? "PENDING",
          decidedAt: approval?.decidedAt ?? null, decisionReason: approval?.reason ?? null,
          reviewedDigest: approval?.proposal.digest ?? null, packet: null, sandbox: null };
        if (approval?.decision !== "APPROVED") return metadata;
        if (proposal.kind === "SANDBOX_QUESTION") {
          const task = await tx.get<SandboxTask>(orgPath(scope.org) + "/sandboxInbox/" + proposal.id);
          if (!task || task.caseId !== scope.id) return metadata;
          const receipt = await tx.get<StoredSandboxReceipt>(orgPath(scope.org) + "/sandboxReceipts/" + proposal.id);
          return { ...metadata, sandbox: { id: task.actionId, environment: task.environment, storedStatus: task.state,
            receivedAt: receiptMatches(receipt, task) ? receipt.receivedAt : null } };
        }
        if (proposal.audience === "STAFF_REVIEW" && member.role !== "REVIEWER") return metadata;
        const packet = await tx.get<Packet>(path + "/packets/" + proposal.id);
        if (!packet || (packet.projection?.audience === "STAFF_REVIEW" && member.role !== "REVIEWER")) return metadata;
        const currentEvidence = Boolean(proposal.evidenceBinding && proposal.evidenceBinding === fingerprint);
        return { ...metadata, packet: { id: packet.id, issuedAt: packet.issuedAt, contentHash: packet.contentHash,
          status: currentEvidence && pack && packetIntact(packet, proposal.id) && this.packetCurrent(packet, row, pack, now) ? "AVAILABLE" : "REVIEW_REQUIRED" } };
      }));
      return { items, cursor: page.cursor, readyAt: page.readyAt };
    });
  }

  async decision(scope: Scope, request: WriteInput, id: string, input: { approve: boolean; digest: string; reason?: DecisionReason }) {
    return this.core.write(scope, request, { case: scope.id, roles: ["REVIEWER"], open: true }, async ctx => {
      const proposal = await ctx.tx.get<StoredProposal>(pathFor(ctx) + "/proposals/" + id);
      if (!proposal) throw hidden();
      const { digest: original, ...binding } = withoutStorage(proposal);
      if (scope.uid === proposal.proposer) throw deny();
      if (original !== input.digest || digest(binding) !== original) throw conflict("PROPOSAL_DIGEST_MISMATCH");
      const path = pathFor(ctx) + "/approvals/" + id;
      const prior = await ctx.tx.get<Approval>(path);
      if (prior) throw conflict("PROPOSAL_ALREADY_DECIDED");
      const reasons: readonly DecisionReason[] = input.approve ? approvalReasons : rejectionReasons;
      const reason = input.reason ?? (input.approve ? "SCOPE_REVIEWED" : "REVIEW_DECLINED");
      if (!reasons.includes(reason)) throw block("DECISION_REASON_MISMATCH");
      if (input.approve) await this.validate(ctx, proposal, scope.uid);
      const approval: Approval = { id, proposal: withoutStorage(proposal), reviewer: scope.uid,
        decidedAt: ctx.now, decision: input.approve ? "APPROVED" : "REJECTED", reason };
      ctx.tx.create(path, approval);
      this.core.audit(ctx, "PROPOSAL_" + approval.decision, id);
      return { id, ...(input.approve ? { approvalId: id } : {}), status: approval.decision };
    });
  }

  private async approval(ctx: HandoffContext, id: string, kind: Proposal["kind"]) {
    const approval = await ctx.tx.get<Approval>(casePath(ctx.org, ctx.record!.id) + "/approvals/" + id);
    if (!approval) throw hidden();
    if (approval.proposal.kind !== kind || approval.decision !== "APPROVED") throw block("APPROVAL_SCOPE_MISMATCH");
    const { digest: fingerprint, ...binding } = approval.proposal;
    if (digest(binding) !== fingerprint) throw conflict("PROPOSAL_DIGEST_MISMATCH");
    return approval;
  }

  async enqueue(scope: Scope, request: WriteInput, approvalId: string) {
    return this.core.write(scope, request, { case: scope.id, roles: ["REVIEWER"] }, async ctx => {
      const approval = await this.approval(ctx, approvalId, "SANDBOX_QUESTION");
      if (approval.reviewer !== scope.uid) throw deny();
      const path = ctx.base + "/sandboxInbox/" + approvalId;
      const existing = await ctx.tx.get<SandboxTask>(path);
      if (existing) return { id: existing.actionId, status: existing.state };
      await this.validate(ctx, approval.proposal, approval.reviewer);
      const { expiresAt, locality, packVersion, questionCode } = approval.proposal;
      const task: SandboxTask = { actionId: approvalId, caseId: scope.id, environment: "SANDBOX", createdAt: ctx.now,
        expiresAt, locality, packVersion, questionCode, state: "QUEUED" };
      ctx.tx.create(path, { id: task.actionId, ...task });
      this.core.audit(ctx, "SANDBOX_TASK_QUEUED", task.actionId);
      return { id: task.actionId, status: task.state };
    });
  }

  async action(scope: Scope, id: string) {
    return this.core.read(scope, async (row, tx, now) => {
      const path = orgPath(scope.org);
      const task = await tx.get<SandboxTask>(path + "/sandboxInbox/" + id);
      if (!task || task.caseId !== scope.id) throw hidden();
      return { ...receiverView(task), ...await this.handoffState({ org: scope.org, now, tx, record: row }, task) };
    });
  }

  async handoffState(ctx: HandoffContext, task: SandboxTask) {
    if (task.state === "ACKED_SANDBOX") {
      const receipt = await ctx.tx.get<StoredSandboxReceipt>(orgPath(ctx.org) + "/sandboxReceipts/" + task.actionId);
      if (receiptMatches(receipt, task)) return { status: task.state, receipt: receiptView(receipt) };
      return { status: "UNKNOWN_RESULT", receipt: null };
    }
    return { status: task.state === "QUEUED" ? await this.availability(ctx, task) : task.state, receipt: null };
  }

  private async availability(ctx: HandoffContext, task: SandboxTask) {
    if (task.expiresAt <= ctx.now) return "EXPIRED";
    if (!this.core.config.sandbox) return "NEEDS_REVIEW";
    const row = ctx.record ?? await ctx.tx.get<CaseRecord>(casePath(ctx.org, task.caseId));
    if (!row) return "NEEDS_REVIEW";
    try {
      const verifiedCtx = { ...ctx, record: row };
      const approval = await this.approval(verifiedCtx, task.actionId, "SANDBOX_QUESTION");
      if (approval.proposal.questionCode !== task.questionCode || approval.proposal.packVersion !== task.packVersion ||
        approval.proposal.locality !== task.locality || approval.proposal.expiresAt !== task.expiresAt) return "NEEDS_REVIEW";
      await this.validate(verifiedCtx, approval.proposal, approval.reviewer);
      return "QUEUED";
    } catch (error) {
      if (error instanceof Error && ["APPROVAL_EXPIRED"].includes(error.message)) return "EXPIRED";
      if (error instanceof Error && "status" in error && Number(error.status) < 500) return "NEEDS_REVIEW";
      throw error;
    }
  }

  async inbox(identity: Identity, query: PageInput) {
    return this.core.store.transaction(async tx => {
      const member = await this.core.member(tx, identity, ["MOCK_RECEIVER"]);
      const now = this.core.clock(), base = orgPath(identity.org);
      const page = await this.core.page<SandboxTask & { id: string }>(tx, base + "/sandboxInbox",
        query, digest([identity.org, identity.uid, "sandbox-pending"]), now, [["state", "==", "QUEUED"]], "createdAt", row => row.createdAt);
      const context = { tx, now, member, org: identity.org, base };
      const items = [];
      for (const task of page.rows) {
        const state = await this.availability(context, task);
        if (state === "QUEUED") items.push(receiverView(task));
        else {
          tx.put(base + "/sandboxInbox/" + task.actionId, { ...task, state });
          this.core.audit({ ...context, id: task.caseId }, "SANDBOX_" + state, task.actionId);
        }
      }
      return { items, cursor: page.cursor, readyAt: now };
    });
  }

  async ack(identity: Identity, request: WriteInput, id: string, key: string) {
    return this.core.write(identity, request, { roles: ["MOCK_RECEIVER"], targetCase: async reader => {
      const task = await reader.get<SandboxTask>(orgPath(identity.org) + "/sandboxInbox/" + id);
      if (!task) throw hidden();
      return task.caseId;
    } }, async ctx => {
      const path = ctx.base + "/sandboxInbox/" + id;
      const task = await ctx.tx.get<SandboxTask & { id: string }>(path);
      if (!task) throw hidden();
      const receiptPath = ctx.base + "/sandboxReceipts/" + id;
      const stored = await ctx.tx.get<StoredSandboxReceipt>(receiptPath);
      if (stored) {
        if (!receiptMatches(stored, task) || stored.receiptKey !== key || stored.receiver !== identity.uid) throw conflict("RECEIPT_CONFLICT");
        return { id, status: "ACKED_SANDBOX", receiptKey: stored.receiptKey };
      }
      if (key !== expectedReceipt(id)) throw conflict("RECEIPT_CONFLICT");
      if (task.state !== "QUEUED") return { id, status: task.state };
      const state = await this.availability(ctx, task);
      if (state !== "QUEUED") {
        ctx.tx.put(path, { ...withoutStorage(task), state });
        this.core.audit({ ...ctx, id: task.caseId }, "SANDBOX_" + state, id);
        return { id, status: state };
      }
      const receipt: SandboxReceipt = { kind: "SANDBOX_ACKNOWLEDGEMENT", actionId: id, receiptKey: key,
        receivedAt: ctx.now, receiver: identity.uid, environment: "SANDBOX" };
      ctx.tx.create(receiptPath, { ...receipt, id, caseId: task.caseId });
      ctx.tx.put(path, { ...withoutStorage(task), state: "ACKED_SANDBOX" });
      this.core.audit({ ...ctx, id: task.caseId }, "SANDBOX_ACKED", id);
      return { id, status: "ACKED_SANDBOX", receiptKey: key };
    });
  }

  async issue(scope: Scope, request: WriteInput, id: string) {
    return this.core.write(scope, request, { case: scope.id, roles: ["REVIEWER"] }, async ctx => {
      const approval = await this.approval(ctx, id, "ISSUE_PACKET");
      if (approval.reviewer !== scope.uid) throw deny();
      const path = pathFor(ctx) + "/packets/" + id;
      const prior = await ctx.tx.get<Packet>(path);
      if (prior) {
        if (!packetIntact(prior, id)) throw block("PACKET_INTEGRITY_MISMATCH");
        await this.validate(ctx, approval.proposal, approval.reviewer);
        return { id, status: "ISSUED_ADVISORY", digest: prior.contentHash };
      }
      await this.validate(ctx, approval.proposal, approval.reviewer);
      const projection = (approval.proposal as StoredProposal).projection;
      if (!projection || projection.audience !== approval.proposal.audience || (projection.valuation?.status === "RANGE" && !this.core.config.numeric)) throw block("PACKET_SCOPE_UNAVAILABLE");
      const contentHash = digest({ projection, issuedAt: ctx.now });
      ctx.tx.create(path, { id, contentHash, projection, approvalId: id, issuedAt: ctx.now, localReceipt: {
        kind: "LOCAL_DESK_RECEIPT", issuedAt: ctx.now, recordId: id, locale: projection.locale, label: words[projection.locale].receipt },
      } satisfies Packet);
      const row = ctx.record!;
      ctx.tx.put(pathFor(ctx), { ...row, stage: "ISSUED_ADVISORY", version: row.version + 1, updatedAt: ctx.now });
      this.core.audit(ctx, "PACKET_ISSUED", id);
      return { id, status: "ISSUED_ADVISORY", version: row.version + 1, revision: row.revision, digest: contentHash };
    });
  }

  private packetCurrent(packet: Packet, row: CaseRecord, pack: Pack, now: string) {
    return this.core.config.reports && row.stage !== "CLOSED" && row.stage !== "WITHDRAWN" &&
      packet.projection.revision === row.revision && pack.version === row.material.packVersion &&
      packet.projection.packVersion === pack.version && this.valuationReleasable(packet.projection.valuation, row, pack, now);
  }

  async packet(scope: Scope, id: string) {
    return this.core.read(scope, async (row, tx, now, member) => {
      if (!this.core.config.reports) throw block("PACKET_RELEASE_UNAVAILABLE");
      this.core.openCase(row);
      const packet = await tx.get<Packet>(casePath(scope.org, scope.id) + "/packets/" + id);
      if (!packet || (packet.projection?.audience === "STAFF_REVIEW" && member.role !== "REVIEWER")) throw hidden();
      if (!packetIntact(packet, id)) throw block("PACKET_INTEGRITY_MISMATCH");
      const approval = await tx.get<Approval>(casePath(scope.org, scope.id) + "/approvals/" + id);
      const binding = (approval?.proposal as StoredProposal | undefined)?.evidenceBinding;
      if (!binding || binding !== await evidenceBinding(tx, scope.org, row)) throw block("PACKET_REVIEW_REQUIRED");
      if (!this.packetCurrent(packet, row, await this.freshPack(tx, scope.org, row, now), now)) throw block("PACKET_REVIEW_REQUIRED");
      return withoutStorage(packet);
    });
  }

  async pdf(scope: Scope, id: string) {
    const packet = await this.packet(scope, id);
    const { report, locale } = packet.projection;
    const label = locale === "kn" ? "ನೀಡಿದ ಸಮಯ" : "Issued";
    const bytes = await this.printer.pdf({ ...report, footer: [report.footer, label + " " + packet.issuedAt].join(" · ") });
    const recheck = await this.packet(scope, id);
    if (recheck.contentHash !== packet.contentHash) throw block("PACKET_REVIEW_REQUIRED");
    return bytes;
  }
}

