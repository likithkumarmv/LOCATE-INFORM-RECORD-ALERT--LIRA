import { realData } from "../config.js";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { Value } from "@sinclair/typebox/value";
import { block, LiRAError } from "../../../packages/contracts/errors.js";
import { redactForAi } from "../../../packages/domain/aiRedact.js";
import { Core, orgPath } from "../core.js";
import type { AgentRequest, AgentTransport } from "./fixtures.js";
import { agentKeys, bannedOutput, inputs, outputs, type AgentKey, type AgentOutput } from "../../../packages/contracts/aiSchemas.js";
import { inventedFigures, offPlan, upgradeAgentKeys, upgradeOutputs, type UpgradeAgentKey } from "../../../packages/contracts/upgradeAgents.js";

const endpoint = "https://agent-prod.studio.lyzr.ai/v3/inference/chat/";
const maxResponseBytes = 32 * 1024;
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

export interface AiResult<K extends AgentKey = AgentKey> {
  agentKey: K; valid: boolean; output: AgentOutput<K> | null; inputSha: string; outputSha: string; latencyMs: number;
}

/** Live Lyzr transport (spec 7.4). The gateway's gate decides whether it may be used. */
export class LyzrAgentTransport implements AgentTransport {
  readonly kind = "LYZR" as const;
  constructor(private readonly apiKey: string, private readonly request: typeof fetch = fetch) {}
  async chat(request: AgentRequest, signal: AbortSignal) {
    const response = await this.request(endpoint, { method: "POST", redirect: "error", signal,
      headers: { "content-type": "application/json", accept: "application/json", "x-api-key": this.apiKey },
      body: JSON.stringify({ user_id: request.userId, agent_id: request.agentId, session_id: request.sessionId, message: request.message }) });
    if (!response.ok) { await response.body?.cancel(); throw new LiRAError(response.status === 429 ? 429 : 503, "AI_PROVIDER_UNAVAILABLE"); }
    const reader = response.body?.getReader();
    if (!reader) throw new LiRAError(503, "AI_RESPONSE_INVALID");
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > maxResponseBytes) {
          await reader.cancel().catch(() => undefined);
          throw new LiRAError(503, "AI_RESPONSE_TOO_LARGE");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const raw = Buffer.concat(chunks, length);
    const body = JSON.parse(raw.toString("utf8")) as { response?: unknown };
    if (typeof body.response !== "string") throw new LiRAError(503, "AI_RESPONSE_INVALID");
    // Models often wrap JSON in a code fence; the schema check still decides whether the answer is used.
    return body.response.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  }
}

/**
 * Spec 8.1. One door for every AI call: allowlist, gate, schema-check the input, redact, budget, call, validate the
 * answer. It returns a suggestion and never applies one; a human accepts or rejects each in the service layer.
 */
export class AiGateway {
  constructor(readonly core: Core, private readonly transport: AgentTransport, private readonly agentIds: Partial<Record<AgentKey | UpgradeAgentKey, string>> = {}) {}

  /** True only when a real model answers; stand-ins never count as the agent having read anything. */
  get live() { return this.transport.kind === "LYZR" && Boolean(this.agentIds.missing_heir); }

  private gate() {
    const { mode, ai } = this.core.config;
    // V16: real data needs a processor agreement and confirmed residency. A live transport needs that too, unless the data is fictional and live agents were switched on.
    const fictionalLive = !realData(mode) && Boolean(ai.live);
    if ((realData(mode) || (this.transport.kind === "LYZR" && !fictionalLive)) && !ai.realDataApproved) throw block("AI_NOT_APPROVED");
  }

  private async reserve(org: string, caseId: string) {
    const { ai } = this.core.config;
    const day = this.core.clock().slice(0, 10);
    await this.core.store.transaction(async tx => {
      const perCase = await tx.get<{ count: number }>(orgPath(org) + "/aiBudgets/case-" + caseId);
      const perDay = await tx.get<{ count: number }>(orgPath(org) + "/aiBudgets/day-" + day);
      if ((perCase?.count ?? 0) >= ai.perCase || (perDay?.count ?? 0) >= ai.perDay) throw new LiRAError(429, "AI_BUDGET_EXCEEDED");
      tx.put(orgPath(org) + "/aiBudgets/case-" + caseId, { id: "case-" + caseId, count: (perCase?.count ?? 0) + 1 });
      tx.put(orgPath(org) + "/aiBudgets/day-" + day, { id: "day-" + day, count: (perDay?.count ?? 0) + 1 });
    });
  }

  /**
   * The six upgrade agents: same gate, redaction and budget, plus a cache keyed on exactly what was sent, so asking the
   * same question twice spends no credit.
   */
  async upgrade(agentKey: UpgradeAgentKey, scope: { org: string; caseId: string }, payload: unknown) {
    if (!(upgradeAgentKeys as readonly string[]).includes(agentKey)) throw new LiRAError(422, "AGENT_NOT_ALLOWED");
    this.gate();
    // Free-form transcripts can contain names and addresses that digit and field redaction cannot remove.
    if (agentKey === "voice_triage" && this.transport.kind === "LYZR") throw block("AI_TRANSCRIPT_NOT_SUPPORTED");
    // Free text can contain names and addresses that a digit redactor cannot reliably remove.
    if (agentKey === "missing_heir" && this.transport.kind === "LYZR" && realData(this.core.config.mode)) throw block("AI_TRANSCRIPT_NOT_SUPPORTED");
    const agentId = this.agentIds[agentKey];
    if (this.transport.kind === "LYZR" && !agentId) throw block("AI_AGENT_NOT_CONFIGURED");
    const safe = redactForAi(payload);
    const message = JSON.stringify(safe);
    const inputSha = sha(message);
    const cachePath = orgPath(scope.org) + "/aiCache/" + sha(JSON.stringify([agentKey, agentId ?? null, this.core.config.ai.kbVersion ?? "v1", this.transport.kind, message]));
    const cached = await this.core.store.get<{ output: unknown; outputSha: string }>(cachePath);
    if (cached) return { agentKey, valid: true, output: cached.output, inputSha, outputSha: cached.outputSha, cached: true, transport: this.transport.kind };
    await this.reserve(scope.org, scope.caseId);
    let raw: string;
    try {
      raw = await this.transport.chat({ agentKey, agentId: agentId ?? "fixture-" + agentKey, userId: "lira-" + this.core.config.mode, sessionId: randomUUID(), message }, AbortSignal.timeout(30_000));
    } catch (error) {
      if (error instanceof LiRAError) throw error;
      throw new LiRAError(503, "AI_PROVIDER_UNAVAILABLE");
    }
    let output: unknown = null;
    try { output = JSON.parse(raw); } catch { /* invalid JSON is recorded as an invalid answer */ }
    const valid = output !== null && Value.Check(upgradeOutputs[agentKey], output) && !bannedOutput.test(raw) && !(agentKey === "price_narrator" && inventedFigures(raw, safe)) && !(agentKey === "case_planner" && offPlan(output, safe));
    const outputSha = sha(raw);
    await this.core.store.transaction(async tx => {
      const id = this.core.ids();
      tx.create(orgPath(scope.org) + "/aiCalls/" + id, { id, agentKey, inputSha, outputSha, valid, at: this.core.clock(), mode: this.core.config.mode });
      if (valid) tx.put(cachePath, { id: cachePath.split("/").at(-1), agentKey, output, outputSha, at: this.core.clock() });
    });
    return { agentKey, valid, output: valid ? output : null, inputSha, outputSha, cached: false, transport: this.transport.kind };
  }

  async call<K extends AgentKey>(agentKey: K, scope: { org: string; caseId: string }, payload: unknown): Promise<AiResult<K>> {
    if (!(agentKeys as readonly string[]).includes(agentKey)) throw new LiRAError(422, "AGENT_NOT_ALLOWED");
    this.gate();
    if (this.transport.kind === "LYZR" && realData(this.core.config.mode) && ["doc_reader_assist", "referral_drafter", "script_checker"].includes(agentKey)) {
      throw block("AI_TRANSCRIPT_NOT_SUPPORTED");
    }
    const schema = inputs[agentKey];
    if (schema.type !== undefined && !Value.Check(schema, payload)) throw new LiRAError(422, "INVALID_AI_INPUT");
    const message = JSON.stringify(redactForAi(payload));
    await this.reserve(scope.org, scope.caseId);
    const started = Date.now();
    const userId = "lira-" + this.core.config.mode + "-" + createHmac("sha256", this.core.config.cursorSecret).update(scope.caseId).digest("hex").slice(0, 16);
    let raw: string;
    try {
      raw = await this.transport.chat({ agentKey, agentId: this.agentIds[agentKey] ?? "fixture-" + agentKey, userId, sessionId: randomUUID(), message }, AbortSignal.timeout(20_000));
    } catch (error) {
      if (error instanceof LiRAError) throw error;
      throw new LiRAError(503, "AI_PROVIDER_UNAVAILABLE");
    }
    let output: unknown = null;
    try { output = JSON.parse(raw); } catch { /* invalid JSON is recorded as an invalid answer */ }
    const valid = output !== null && Value.Check(outputs[agentKey], output) && !bannedOutput.test(raw);
    const result: AiResult<K> = { agentKey, valid, output: valid ? output as AgentOutput<K> : null, inputSha: sha(message), outputSha: sha(raw), latencyMs: Date.now() - started };
    // Audit: shas and a valid flag only, never content (spec 7.4).
    await this.core.store.transaction(async tx => {
      const id = this.core.ids();
      tx.create(orgPath(scope.org) + "/aiCalls/" + id, { id, agentKey, inputSha: result.inputSha, outputSha: result.outputSha, valid, latencyMs: result.latencyMs, at: this.core.clock(), mode: this.core.config.mode });
    });
    return result;
  }
}
