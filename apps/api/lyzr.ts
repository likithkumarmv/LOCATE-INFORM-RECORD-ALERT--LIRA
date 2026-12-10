import { randomUUID } from "node:crypto";
import { fixtureSource } from "../../fixtures/corpus.js";
import { block, LiRAError } from "../../packages/contracts/errors.js";
import type { SyntheticModel } from "../../packages/domain/ports.js";

const endpoint = "https://agent-prod.studio.lyzr.ai/v3/inference/chat/";
const maxResponseBytes = 2_048;

export class LyzrFixtureModel implements SyntheticModel {
  readonly engine = "LYZR";
  private calls = 0;

  constructor(
    private readonly apiKey: string,
    private readonly agentId: string,
    private readonly callLimit: number,
    private readonly request: typeof fetch = fetch,
  ) {}

  async propose(input: Parameters<SyntheticModel["propose"]>[0], signal: AbortSignal): Promise<unknown> {
    const ids = input.fixtureId === "mutation-conflict-v1" ? ["rtc-clean-v1", input.fixtureId] : [input.fixtureId];
    const examples = ids.map(fixtureId => {
      const fixture = fixtureSource(fixtureId, "2026-12-09", "synthetic");
      if (!fixture) throw block("FIXTURE_MODEL_SCOPE_REQUIRED");
      return { fixtureId, fields: fixture.candidates
        .filter(candidate => candidate.fieldCode === "PARCEL" || candidate.fieldCode === "EXTENT")
        .map(candidate => ({ field: candidate.fieldCode, original: candidate.original })) };
    });
    signal.throwIfAborted();
    if (this.calls >= this.callLimit) throw new LiRAError(429, "FIXTURE_MODEL_LIMIT_REACHED");
    this.calls++;
    const response = await this.request(endpoint, {
      method: "POST", redirect: "error", signal,
      headers: { "content-type": "application/json", "accept": "application/json", "x-api-key": this.apiKey },
      body: JSON.stringify({
        user_id: "lira-fictional-demo",
        agent_id: this.agentId,
        session_id: this.agentId + "-" + randomUUID(),
        message: JSON.stringify({
          task: "Use these fictional fields only. Return JSON with exactly one suggestion: REVIEW_SOURCE or RECHECK_PACK.",
          goal: input.goal, examples,
        }),
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new LiRAError(response.status === 429 ? 429 : 503, "FIXTURE_MODEL_UNAVAILABLE");
    }
    if (!response.body || Number(response.headers.get("content-length")) > maxResponseBytes) {
      await response.body?.cancel();
      return null;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxResponseBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
      const raw = JSON.parse(Buffer.concat(chunks, size).toString("utf8")) as { response?: unknown };
      return typeof raw?.response === "string" && raw.response.length <= 200 ? JSON.parse(raw.response) as unknown : null;
    } catch (error) {
      if (signal.aborted) throw error;
      return null;
    } finally {
      reader.releaseLock();
    }
  }
}

