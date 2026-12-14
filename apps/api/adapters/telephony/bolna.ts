import { LiRAError } from "../../../../packages/contracts/errors.js";
import { FakeTelephony } from "./fake.js";

/** Real voice calls through a Bolna agent, only to numbers listed by the owner of the deployment (docs/BOLNA_AGENT.md). */
export interface BolnaSettings { apiKey: string; agentId: string; allowed: string[] }
export interface LiveCall { attemptToken: string; executionId: string; to: string; status: string }
export const finishedCall = new Set(["completed", "no-answer", "busy", "failed", "canceled", "stopped", "error", "balance-low", "not-allowed"]);
const base = "https://api.bolna.ai";

export class BolnaTelephony extends FakeTelephony {
  readonly sendsSms = false;
  readonly live: LiveCall[] = [];
  constructor(webhookToken: string, private readonly settings: BolnaSettings, private readonly request: typeof fetch = fetch) { super(webhookToken); }

  private call(path: string, init: RequestInit = {}) {
    return this.request(base + path, { ...init, redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { authorization: "Bearer " + this.settings.apiKey, "content-type": "application/json" } });
  }

  /** A call that cannot be placed is recorded as such; nothing is ever pretended. SMS is not sent by this adapter. */
  override async startCall(input: { attemptToken: string; to: string; scriptVersion: string }) {
    let executionId = "", status = "not-allowed";
    if (this.settings.allowed.includes(input.to)) {
      // An interrupted request can have been accepted by the provider, so it needs reconciliation.
      status = "unknown";
      try {
        const response = await this.call("/call", { method: "POST", body: JSON.stringify({ agent_id: this.settings.agentId, recipient_phone_number: input.to }) });
        const body = await response.json() as { execution_id?: string; run_id?: string };
        executionId = body.execution_id ?? body.run_id ?? "";
        if (response.ok && executionId) status = "queued";
        else if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) status = "failed";
      } catch { /* acceptance remains unknown */ }
    }
    this.live.push({ attemptToken: input.attemptToken, executionId, to: input.to, status });
    return { providerRef: executionId || status };
  }

  async execution(id: string) {
    const response = await this.call("/executions/" + encodeURIComponent(id));
    if (!response.ok) throw new LiRAError(503, "CALL_PROVIDER_UNAVAILABLE");
    return await response.json() as { status?: string; extracted_data?: unknown };
  }
}

/** Bolna nests extractions by category, with the value as a string or under `objective`/`subjective`. */
function find(data: unknown, key: string): unknown {
  if (!data || typeof data !== "object") return undefined;
  const record = data as Record<string, unknown>;
  if (key in record) {
    const value = record[key];
    if (value && typeof value === "object") { const inner = value as Record<string, unknown>; return inner.objective ?? inner.subjective; }
    return value;
  }
  for (const child of Object.values(record)) { const found = find(child, key); if (found !== undefined) return found; }
  return undefined;
}

/**
 * The heard script, driven by what the agent extracted. Anything missing or unclear stops the script there,
 * so an heir is never marked heard without an explicit confirmation (V2). Spoken answers go to human review (R02).
 */
export function callSteps(extracted: unknown): { digits: string; spoken?: boolean }[] {
  const answer = (key: string) => {
    const value = String(find(extracted, key) ?? "").trim().toLowerCase();
    return value === "yes" || value === "true" ? "yes" : value === "no" || value === "false" ? "no" : value === "dispute" ? "dispute" : undefined;
  };
  const safe = answer("safe_to_talk");
  if (safe !== "yes") return safe === "no" ? [{ digits: "9" }] : [];
  const steps: { digits: string; spoken?: boolean }[] = [{ digits: "1" }];
  for (const key of ["anyone_missing", "anyone_wrong"]) {
    const given = answer(key);
    if (!given) return steps;
    steps.push({ digits: given === "no" ? "1" : given === "yes" ? "2" : "3", spoken: true });
  }
  if (answer("confirmed") !== "yes") return steps;
  steps.push({ digits: "1" });
  const consent = answer("consent");
  if (consent) steps.push({ digits: consent === "yes" ? "1" : "2" });
  return steps;
}
