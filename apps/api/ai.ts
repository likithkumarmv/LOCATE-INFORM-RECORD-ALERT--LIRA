import { block, conflict, hidden } from "../../packages/contracts/errors.js";
import type { Flag, PersonFlag, Role } from "../../packages/contracts/model.js";
import { casePath, Core, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { Files } from "./files.js";
import type { AiGateway } from "./ai/gateway.js";
import { objectorCodes, type AgentKey, type AgentOutput } from "../../packages/contracts/aiSchemas.js";
import type { UpgradeAgentKey } from "../../packages/contracts/upgradeAgents.js";
import type { Upgrades } from "./upgrades.js";

type Kind = "doc_reader_assist" | "objector" | "referral_drafter" | "staff_explainer";
interface Suggestion {
  id: string; agentKey: AgentKey | UpgradeAgentKey; status: "SUGGESTED" | "ACCEPTED" | "REJECTED" | "INVALID"; output: unknown; inputSha: string; outputSha: string;
  createdAt: string; createdBy: string; decidedBy?: string; decidedAt?: string;
}
const who: Record<Kind, Role[]> = { doc_reader_assist: ["OPERATOR"], objector: ["REVIEWER", "CENTRAL_REVIEWER"], referral_drafter: ["OPERATOR"],
  staff_explainer: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"] };
// An accepted objector finding becomes a flag; two humans must close it (V15). Codes with no matching flag kind stay as notes.
const flagFor: Partial<Record<typeof objectorCodes[number], PersonFlag>> = { MISSING_DAUGHTER_BRANCH: "POSSIBLE_MISSING_HEIR", PREDECEASED_BRANCH_UNASKED: "POSSIBLE_MISSING_HEIR",
  WIDOW_UNLISTED: "POSSIBLE_MISSING_HEIR", SINGLE_SOURCE_NUMBER: "SINGLE_SOURCE_NUMBER", SAME_DAY_CONFIRMATIONS: "SAME_DAY_FEMALE_CONFIRMATIONS", GRANT_OR_TRUST_LAND: "GRANT_OR_TRUST_LAND",
  LINEAGE_GAP: "LINEAGE_GAP", DEATH_CLAIM_UNVERIFIED: "DEATH_CLAIM_UNVERIFIED", GUARDIAN_CONFLICT: "GUARDIAN_CONFLICT", EXISTING_CHARGE: "EXISTING_CHARGE", PERSONAL_LAW_REVIEW: "PERSONAL_LAW_ROUTE" };

/** M8: AI suggestions go through the gateway, are stored as SUGGESTED, and only a human decision changes anything. */
export class Ai {
  constructor(readonly core: Core, private readonly gateway: AiGateway, private readonly files: Files, private readonly upgrades: Upgrades) {}

  private static readonly upgradeRoles: Record<UpgradeAgentKey, Role[]> = { doc_crosschecker: ["OPERATOR", "REVIEWER"], gap_audit: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"],
    voice_triage: ["CENTRAL_REVIEWER"], bank_objector: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"], price_narrator: ["OPERATOR", "REVIEWER"], resolution_guide: ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"] };

  /** Each upgrade agent sees tokens and codes the server built; only the triage transcript is typed by a person. */
  private async upgradeInput(scope: Scope, agent: UpgradeAgentKey, given?: { heirToken: string; language: string; sttTranscript: string }) {
    const view = await this.upgrades.view(scope);
    const state = await this.core.read(scope, async (_row, reader) => this.files.state(reader, scope.org, scope.id), Ai.upgradeRoles[agent]);
    const caseToken = "CASE_" + digest([scope.org, scope.id]).slice(0, 8);
    const open = state.people.filter(person => !person.protected);
    const heirs = open.map(person => ({ token: person.displayToken, relation: person.relationToDeceased.kin, alive: person.alive.state === "ALIVE", gender: person.sexReported,
      status: person.contactStatus }));
    const documents = view.documents as unknown as { docType: string; structuredFields: object; discrepancyFlags: { code: string; severity: string }[] }[];
    if (agent === "doc_crosschecker") return { caseToken, declaredHeirs: heirs, ocrDocuments: documents.map((doc, index) => ({ docId: "DOC_" + (index + 1), docType: doc.docType, ...doc.structuredFields,
      flags: doc.discrepancyFlags.map(flag => ({ code: flag.code, severity: flag.severity })) })) };
    if (agent === "gap_audit") return { caseToken, personalLaw: view.gates.personalLaw, warnings: view.gates.warnings, claimedOralPartition: view.gates.warnings.includes("INVALID_ORAL_PARTITION_WARNING"),
      heirs, deterministicOpenQuestions: state.rules?.openQuestions ?? [], registry: view.profile.landRegistryType };
    if (agent === "voice_triage") {
      if (!given || !open.some(person => person.displayToken === given.heirToken)) throw hidden();
      return { caseToken, ...given, ivrStep: "STEP_1_MISSING_HEIR" };
    }
    if (agent === "bank_objector") return { caseToken, readinessState: state.result.state, reasons: state.result.reasons, heirSummary: heirs,
      documentTypes: documents.map(doc => doc.docType), spatial: view.reconciliation, flagsOpen: state.flags.filter(flag => !flag.closedBy).map(flag => flag.kind) };
    if (agent === "price_narrator") {
      if (!view.result) throw block("PRICE_INPUTS_REQUIRED");
      return { caseToken, landRegistryType: view.profile.landRegistryType, ...view.result };
    }
    return { caseToken, readiness: state.result.state, reasons: state.result.reasons, mediationEligible: view.gates.mediationEligible,
      mediationBlockReasons: view.gates.mediationBlockReasons, buyout: view.buyout, omittedHeirs: (view.postMutation as unknown as { omittedHeirTokens: string[] }[]).flatMap(row => row.omittedHeirTokens) };
  }

  async suggestUpgrade(scope: Scope, request: WriteInput, agent: UpgradeAgentKey, given?: { heirToken: string; language: string; sttTranscript: string }) {
    const result = await this.gateway.upgrade(agent, { org: scope.org, caseId: scope.id }, await this.upgradeInput(scope, agent, given));
    return this.core.write(scope, request, { roles: Ai.upgradeRoles[agent], match: true, open: true, case: scope.id }, async ctx => {
      const id = this.core.ids();
      const status: Suggestion["status"] = result.valid ? "SUGGESTED" : "INVALID";
      ctx.tx.create(casePath(ctx.org, scope.id) + "/aiSuggestions/" + id, { id, agentKey: agent, status, output: result.output, inputSha: result.inputSha,
        outputSha: result.outputSha, createdAt: ctx.now, createdBy: ctx.member.uid } satisfies Suggestion);
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "AI_SUGGESTION_" + status, id);
      return { id, status, version: next.version };
    });
  }

  /** The tokenised case projection the objector and explainer see: no names, numbers, addresses or protected people. */
  private async projection(scope: Scope, agent: "objector" | "staff_explainer") {
    return this.core.read(scope, async (_row, reader) => {
      const state = await this.files.state(reader, scope.org, scope.id);
      const tokenOf = new Map(state.people.map(person => [person.id, person.displayToken]));
      if (agent === "staff_explainer") return { state: state.result.state, reasons: state.result.reasons, counts: { people: state.people.length, flags: state.flags.length } };
      return {
        persons: state.people.map(person => ({ token: person.displayToken, kin: person.relationToDeceased.kin, claim: person.relationToDeceased.claim, alive: person.alive.state,
          sex: person.sexReported, branchOf: person.branchOf ? tokenOf.get(person.branchOf) : undefined, contactStatus: person.contactStatus, protected: person.protected })),
        flags: state.flags.map(flag => ({ kind: flag.kind, persons: flag.persons.map(id => tokenOf.get(id)).filter(Boolean), closed: Boolean(flag.closedBy) })),
        openQuestions: state.rules?.openQuestions ?? [], routing: state.rules?.routing ?? [],
      };
    }, who[agent]);
  }

  async suggest(scope: Scope, request: WriteInput, agent: Kind, input?: unknown) {
    const payload = agent === "objector" || agent === "staff_explainer" ? await this.projection(scope, agent) : input;
    if (agent === "doc_reader_assist" || agent === "referral_drafter") await this.core.read(scope, async () => undefined, who[agent]);
    const result = await this.gateway.call(agent, { org: scope.org, caseId: scope.id }, payload);
    return this.core.write(scope, request, { roles: who[agent], match: true, open: true, case: scope.id }, async ctx => {
      const id = this.core.ids();
      const row: Suggestion = { id, agentKey: agent, status: result.valid ? "SUGGESTED" : "INVALID", output: result.output, inputSha: result.inputSha, outputSha: result.outputSha,
        createdAt: ctx.now, createdBy: ctx.member.uid };
      ctx.tx.create(casePath(ctx.org, scope.id) + "/aiSuggestions/" + id, row);
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "AI_SUGGESTION_" + row.status, id);
      return { id, status: row.status, version: next.version };
    });
  }

  async list(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => ({ checkedAt: now,
      items: (await reader.list<Suggestion>(casePath(scope.org, scope.id) + "/aiSuggestions", { limit: 100 })).map(row => ({ id: row.id, agentKey: row.agentKey, status: row.status,
        output: row.output, createdAt: row.createdAt })) }), ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]);
  }

  /** G03/G07: a person accepts or rejects each suggestion. Nothing is applied before this. */
  async decide(scope: Scope, request: WriteInput, id: string, accept: boolean) {
    return this.core.write(scope, request, { roles: ["REVIEWER", "CENTRAL_REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const path = casePath(ctx.org, scope.id) + "/aiSuggestions/" + id;
      const row = await ctx.tx.get<Suggestion>(path);
      if (!row) throw hidden();
      if (row.status !== "SUGGESTED") throw conflict("SUGGESTION_ALREADY_DECIDED");
      if (accept && row.agentKey === "objector") {
        const people = await ctx.tx.list<{ id: string; displayToken: string }>(casePath(ctx.org, scope.id) + "/persons", { limit: 41 });
        const idOf = new Map(people.map(person => [person.displayToken, person.id]));
        for (const finding of (row.output as AgentOutput<"objector">).findings) {
          const kind = flagFor[finding.code];
          if (!kind) continue;
          const persons = finding.persons.map(token => idOf.get(token)).filter((value): value is string => Boolean(value));
          const flagId = digest([kind, persons]).slice(0, 24);
          if (await ctx.tx.get(casePath(ctx.org, scope.id) + "/flags/" + flagId)) continue;
          ctx.tx.create(casePath(ctx.org, scope.id) + "/flags/" + flagId, { id: flagId, kind, raisedBy: "OBJECTOR_AGENT", persons, evidence: [], createdAt: ctx.now } satisfies Flag & { id: string });
        }
      }
      ctx.tx.put(path, { ...row, status: accept ? "ACCEPTED" : "REJECTED", decidedBy: ctx.member.uid, decidedAt: ctx.now });
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, accept ? "AI_SUGGESTION_ACCEPTED" : "AI_SUGGESTION_REJECTED", id);
      return { id, status: accept ? "ACCEPTED" : "REJECTED", version: next.version };
    });
  }
}
