import { maskAadhaar } from "../../packages/evidence/redact.js";
import { realData } from "./config.js";
import { fixtureIds, fixtureSource } from "../../fixtures/corpus.js";
import { block, deny, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { Candidate, Goal, SourceInput } from "../../packages/contracts/model.js";
import { checklist } from "../../packages/domain/policy.js";
import type { SyntheticModel } from "../../packages/domain/ports.js";
import type { EvidenceKind, ExtractionCoverage, Extractor } from "../../packages/evidence/importer.js";
import { Cases } from "./cases.js";
import { casePath, caseRoles, Core, orgPath, type Scope, type WriteInput } from "./core.js";
import { withoutStorage } from "./integrity.js";

type Job = {
  id: string; caseId: string; actor: string; status: "PENDING" | "WORKING" | "COMPLETED" | "NEEDS_SOURCE";
  createdAt: string; expiresAt: string; expectedVersion: number; attempts: number; sourceId?: string; error?: string; coverage?: ExtractionCoverage;
};
type ModelStatus = "OFF" | "SKIPPED" | "AVAILABLE" | "TIMEOUT" | "LIMITED" | "INVALID" | "UNAVAILABLE";
interface Run {
  id: string; caseId: string; revision: number; goal: Goal;
  state: "PENDING" | "COMPLETED"; expiresAt: string; steps: string[];
  sourceIds: string[]; packVersion: string | null; reason: string; nextActionCode: string;
  provider: ModelStatus; providerEngine?: "GEMINI" | "LYZR"; providerSuggestion?: "REVIEW_SOURCE" | "RECHECK_PACK"; providerMs?: number;
}

export class Workers {
  private readonly previews = new Map<string, { candidates: Candidate[]; expires: number }>();
  private readonly pending = new Set<string>();
  private closing = false;
  private readonly work = new Set<Promise<void>>();

  constructor(readonly core: Core, readonly cases: Cases, readonly extractor: Extractor, readonly model?: SyntheticModel) {}
  private launch(op: () => Promise<void>) {
    const promise = op().catch(() => undefined).finally(() => this.work.delete(promise));
    this.work.add(promise);
  }
  async close() {
    this.closing = true;
    await Promise.allSettled(this.work);
    this.previews.clear();
  }

  async upload(scope: Scope, request: WriteInput, input: SourceInput, bytes: Buffer, format: EvidenceKind, checksum: string) {
    if (this.closing || this.work.size >= 2) throw new LiRAError(429, "DESK_BUSY");
    const payload = { input, format, checksum };
    const accepted = await this.core.write(scope, { ...request, payload }, { case: scope.id, roles: ["OPERATOR"], open: true, match: true }, async ctx => {
      const id = this.core.ids();
      ctx.tx.create(ctx.base + "/jobs/" + id, {
        id, caseId: scope.id, actor: scope.uid, status: "PENDING", attempts: 0, createdAt: ctx.now,
        expiresAt: new Date(Date.parse(ctx.now) + 90_000).toISOString(), expectedVersion: ctx.record!.version,
      } satisfies Job);
      this.core.audit(ctx, "DESK_SOURCE_JOB_RESERVED", id);
      return { id, status: "PENDING" };
    });
    const path = orgPath(scope.org) + "/jobs/" + accepted.id;
    if (this.pending.has(path)) { bytes.fill(0); return accepted; }
    this.pending.add(path);
    const job = await this.core.store.get<Job>(path).catch(() => undefined);
    if (job?.status !== "PENDING") {
      this.pending.delete(path);
      bytes.fill(0);
      return accepted;
    }
    this.launch(async () => {
      try {
        const started = await this.core.store.transaction(async tx => {
          const fresh = await tx.get<Job>(path);
          if (!fresh || fresh.status !== "PENDING" || fresh.expiresAt <= this.core.clock()) return false;
          tx.put(path, { ...withoutStorage(fresh), status: "WORKING", attempts: 1 });
          return true;
        });
        if (!started) return;
        const sourceId = this.core.ids();
        const extraction = await this.extractor.extract(bytes, format, sourceId);
        const result = await this.core.write(scope, { route: "import-complete", payload: { job: job.id }, key: job.id,
          ifMatch: '"v' + job.expectedVersion + '"' }, { case: scope.id, roles: ["OPERATOR"], open: true, match: true }, async ctx => {
          const current = await ctx.tx.get<Job>(path);
          if (!current || current.status !== "WORKING" || current.expiresAt <= ctx.now) throw block("DESK_HANDLE_EXPIRED");
          const result = await this.cases.addSource(ctx, sourceId, input, extraction.pages, "DOCUMENT_PRESENTED", extraction.sha256);
          ctx.tx.put(path, { ...withoutStorage(job), attempts: 1, status: extraction.status === "CANDIDATES" ? "COMPLETED" : "NEEDS_SOURCE",
            sourceId: result.id, ...(extraction.coverage ? { coverage: extraction.coverage } : {}),
            ...(extraction.status === "NEEDS_SOURCE" ? { error: "NO_CONFIDENT_CANDIDATES_USE_MANUAL" } : {}) });
          return result;
        });
        for (const [key, value] of this.previews) if (value.expires <= Date.now()) this.previews.delete(key);
        if (result.id === sourceId && this.previews.size < 32) this.previews.set(path, { candidates: extraction.candidates.map(candidate => ({ ...candidate, original: maskAadhaar(candidate.original) })), expires: Date.now() + 600_000 });
      } catch (error) {
        const code = error instanceof LiRAError ? error.code : "SOURCE_WORKER_UNAVAILABLE";
        await this.core.store.transaction(async tx => {
          const current = await tx.get<Job>(path);
          if (current?.status === "WORKING") tx.put(path, { ...withoutStorage(current), status: "NEEDS_SOURCE", error: code });
        });
      } finally { bytes.fill(0); this.pending.delete(path); }
    });
    return accepted;
  }

  async job(org: string, uid: string, id: string) {
    return this.core.store.transaction(async tx => {
      const member = await this.core.member(tx, { org, uid }, caseRoles);
      const path = orgPath(org) + "/jobs/" + id;
      const job = await tx.get<Job>(path);
      if (!job) throw hidden();
      await this.core.scoped(tx, { org, uid, id: job.caseId }, member);
      const expired = ["PENDING", "WORKING"].includes(job.status) && job.expiresAt <= this.core.clock();
      if (expired) tx.put(path, { ...withoutStorage(job), status: "NEEDS_SOURCE", error: "DESK_HANDLE_EXPIRED" });
      const preview = this.previews.get(path);
      // Older jobs did not record coverage, so absence must remain unknown rather than complete.
      const extractionIncomplete = job.coverage ? job.coverage.candidatesTruncated || job.coverage.pages.some(page => page.ocr !== "COMPLETED") : null;
      return { id, kind: "SOURCE_IMPORT", status: expired ? "NEEDS_SOURCE" : job.status, submittedAt: job.createdAt,
        sourceId: job.sourceId ?? null, error: expired ? "DESK_HANDLE_EXPIRED" : job.error ?? null,
        coverage: job.coverage ?? null, extractionIncomplete,
        transientCandidates: job.actor === uid && preview && preview.expires > Date.now() ? preview.candidates : [] };
    });
  }

  async agent(scope: Scope, request: WriteInput, fixtureId?: string) {
    if (fixtureId && (!fixtureIds.includes(fixtureId) || realData(this.core.config.mode))) throw block("FIXTURE_MODEL_SCOPE_REQUIRED");
    if (this.closing || this.work.size >= 12) throw new LiRAError(429, "WORKER_BUSY");
    const result = await this.core.write(scope, request, { roles: caseRoles, case: scope.id, open: true, match: true }, async ctx => {
      const row = ctx.record!;
      const pack = await this.core.pack(ctx.tx, scope.org, row.material.input.locality, ctx.now);
      const plan = checklist(row.material, pack, ctx.now);
      const id = this.core.ids();
      const path = ctx.base + "/runs/" + id;
      const useModel = !!(this.model && fixtureId && plan.readiness !== "QUESTIONS_ONLY");
      const counterPath = casePath(scope.org, scope.id) + "/modelBudgets/" + row.revision;
      const budget = useModel ? await ctx.tx.get<{ calls: number }>(counterPath) : undefined;
      const allowed = useModel && (budget?.calls ?? 0) < 2;
      const steps = ["READ_GOAL", "LOAD_TYPED_REFS", "CHECK_PACK", "PLAN_QUESTION"];
      if (plan.readiness === "REVIEW_REQUIRED") steps.push("REPLAN_ONCE");
      const run: Run = { id, caseId: scope.id, revision: row.revision, goal: row.material.input.goal, sourceIds: row.material.sources.map(source => source.id),
        steps, packVersion: plan.packVersion, reason: plan.readiness, nextActionCode: plan.questionCode,
        state: allowed ? "PENDING" : "COMPLETED", provider: allowed ? "SKIPPED" : this.model && fixtureId ? "LIMITED" : "OFF",
        ...(allowed && this.model?.engine ? { providerEngine: this.model.engine } : {}),
        expiresAt: new Date(Date.parse(ctx.now) + 20_000).toISOString() };
      if (allowed) ctx.tx.put(counterPath, { id: String(row.revision), calls: (budget?.calls ?? 0) + 1 });
      ctx.tx.create(path, run);
      this.core.audit(ctx, "AGENT_RUN_STAGED", id);
      return { id, status: run.state };
    });
    if (result.status !== "PENDING" || !this.model || !fixtureId) return result;
    const path = orgPath(scope.org) + "/runs/" + result.id;
    const claim = await this.core.store.transaction(async tx => {
      const run = await tx.get<Run & { claimed?: true }>(path);
      if (!run || run.claimed || run.state !== "PENDING" || run.expiresAt <= this.core.clock()) return undefined;
      tx.put(path, { ...withoutStorage(run), claimed: true });
      return withoutStorage(run);
    });
    if (!claim) return result;
    const model = this.model;
    this.launch(async () => {
      const start = performance.now();
      const signal = AbortSignal.timeout(12_000);
      let provider: ModelStatus = "INVALID";
      let providerSuggestion: Run["providerSuggestion"];
      const guard = new Promise<never>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
      try {
        const output = await Promise.race([guard, model.propose({ fixtureId, goal: claim.goal }, signal)]);
        if (typeof output === "object" && output !== null && Object.keys(output).join(",") === "suggestion") {
          const candidate = (output as { suggestion: unknown }).suggestion;
          if (candidate === "REVIEW_SOURCE" || candidate === "RECHECK_PACK") {
            provider = "AVAILABLE";
            providerSuggestion = candidate;
          }
        }
      } catch (error) {
        provider = signal.aborted ? "TIMEOUT" : error instanceof LiRAError && error.status === 429 ? "LIMITED" : "UNAVAILABLE";
      }
      const providerMs = Math.round(performance.now() - start);
      await this.core.store.transaction(async tx => {
        const current = await tx.get<Run>(path);
        if (current?.state === "PENDING") tx.put(path, { ...claim, provider, providerMs, state: "COMPLETED",
          ...(providerSuggestion ? { providerSuggestion } : {}) });
      });
    });
    return result;
  }

  async run(scope: Scope, id: string) {
    return this.core.read(scope, async (row, reader, now) => {
      const found = await reader.get<Run & { claimed?: boolean }>(orgPath(scope.org) + "/runs/" + id);
      if (!found || found.caseId !== scope.id) throw hidden();
      const { claimed, caseId, ...run } = withoutStorage(found);
      void claimed;
      void caseId;
      const stalled = run.state === "PENDING" && run.expiresAt <= now;
      return { ...run, state: stalled ? "COMPLETED" : run.state,
        provider: stalled ? "TIMEOUT" : run.provider, stale: row.revision !== run.revision };
    });
  }
}

export class GeminiFixtureModel implements SyntheticModel {
  readonly engine = "GEMINI";
  constructor(private readonly apiKey: string, private readonly model: string) {}
  async propose(input: { fixtureId: string; goal: Goal }, signal: AbortSignal) {
    const stable = fixtureSource(input.fixtureId, "2026-12-09", "synthetic");
    if (!stable) throw deny();
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + this.model + ":generateContent", {
      method: "POST", redirect: "error", signal, headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: JSON.stringify({ task: "Suggest REVIEW_SOURCE or RECHECK_PACK for this fictional exercise", goal: input.goal,
          snippet: stable.candidates.map(candidate => ({ field: candidate.fieldCode, text: candidate.original })) }) }] }],
        generationConfig: { maxOutputTokens: 128, responseMimeType: "application/json", responseSchema: {
          type: "OBJECT", properties: { suggestion: { type: "STRING", enum: ["REVIEW_SOURCE", "RECHECK_PACK"] } }, required: ["suggestion"],
        } },
      }),
    });
    if (!response.ok) throw new LiRAError(response.status === 429 ? 429 : 503, "FIXTURE_MODEL_UNAVAILABLE");
    const raw = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
    return text && text.length <= 200 ? JSON.parse(text) as unknown : null;
  }
}

