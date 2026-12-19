/**
 * The case agent: it reads the file, looks for real cases like it, asks the planner what to check, runs those specialists,
 * plans again with what they found, and remembers what changed since its last visit. It never changes a file or contacts
 * anyone: what it wants done is listed for a person to press.
 */
import type { Role } from "../../packages/contracts/model.js";
import { LiRAError } from "../../packages/contracts/errors.js";
import type { UpgradeAgentKey } from "../../packages/contracts/upgradeAgents.js";
import { similarCases, situationsOf, type Situation } from "../../packages/domain/v2/realCases.js";
import type { Ai } from "./ai.js";
import { casePath, Core, type Scope, type WriteInput } from "./core.js";
import type { Files } from "./files.js";
import type { Upgrades } from "./upgrades.js";

export interface Step { kind: "WORK_LOOKED" | "WORK_CHANGED" | "WORK_SEARCHED" | "WORK_PLANNED" | "WORK_ASKED" | "WORK_STOPPED"; codes: string[]; agent?: UpgradeAgentKey }
export interface AgentActivity {
  agent: UpgradeAgentKey;
  status: "RUNNING" | "VALIDATED" | "REJECTED" | "FAILED";
  transport?: "LYZR" | "FIXTURE";
  cached?: boolean;
  elapsedMs?: number;
  codes: string[];
}
export interface Work { id: string; at: string; by: string; steps: Step[]; next: string[]; why: { code: string; whyEn: string; whyKn: string }[]; situations: Situation[]; cases: number[]; activity?: AgentActivity[] }

const staff: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"];
const rounds = 2;
/** Codes only, from whichever specialist answered. */
const findingsOf = (agent: UpgradeAgentKey, output: unknown): string[] => {
  const o = output as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- each shape was already checked against its schema.
  const found: unknown[] = agent === "gap_audit" ? [...o.potentialOmittedBranches.map((row: { branchCode: string }) => row.branchCode), ...o.missingDocumentSuggestions.map((row: { docType: string }) => row.docType)]
    : agent === "bank_objector" ? o.vaoAudit.findings.map((row: { code: string }) => row.code)
    : agent === "doc_crosschecker" ? o.rtcRedFlags.map((row: { flagCode: string }) => row.flagCode)
    : agent === "resolution_guide" ? [o.resolutionPathway] : [];
  // "OPEN_QUESTION:DEATH_DATE:<id>" becomes "DEATH_DATE": a screen never needs a person code or an internal id.
  return [...new Set(found.map(item => String(item).split(":").filter(part => !/^H\d+$|-[0-9a-f]{4}-|^id\d+$/.test(part)).at(-1) ?? ""))].filter(Boolean).slice(0, 8);
};

export class AgentWork {
  private readonly active = new Map<string, AgentActivity[]>();

  constructor(readonly core: Core, private readonly ai: Ai, private readonly upgrades: Upgrades, private readonly files: Files) {}

  private history(scope: Scope) {
    return this.core.read(scope, async (_row, reader) => (await reader.list<Work>(casePath(scope.org, scope.id) + "/agentWork", { limit: 50 })).sort((a, b) => a.at.localeCompare(b.at)), staff);
  }

  async latest(scope: Scope) {
    const runs = await this.history(scope);
    return { runs: runs.length, latest: runs.at(-1) ?? null, active: this.active.get(casePath(scope.org, scope.id)) ?? null };
  }

  async run(scope: Scope, request: WriteInput) {
    await this.core.read(scope, async () => undefined, staff);
    const path = casePath(scope.org, scope.id);
    if (this.active.has(path)) throw new LiRAError(409, "AGENT_RUN_ACTIVE");
    const activity: AgentActivity[] = [];
    this.active.set(path, activity);
    try {
      return await this.runCase(scope, request, activity);
    } finally {
      this.active.delete(path);
    }
  }

  private async ask(scope: Scope, activity: AgentActivity[], agent: UpgradeAgentKey, extra?: object) {
    const row: AgentActivity = { agent, status: "RUNNING", codes: [] };
    const start = performance.now();
    activity.push(row);
    try {
      const result = await this.ai.ask(scope, agent, extra);
      row.status = result.valid ? "VALIDATED" : "REJECTED";
      row.transport = result.transport;
      row.cached = result.cached;
      if (result.valid && agent !== "case_planner") row.codes = findingsOf(agent, result.output);
      return result;
    } catch (error) {
      row.status = "FAILED";
      row.codes = [error instanceof LiRAError ? error.code : "AI_PROVIDER_UNAVAILABLE"];
      throw error;
    } finally {
      row.elapsedMs = Math.round(performance.now() - start);
    }
  }

  private async runCase(scope: Scope, request: WriteInput, activity: AgentActivity[]) {
    const view = await this.upgrades.view(scope);
    const { state, goal, loan, will, role } = await this.core.read(scope, async (row, reader, _now, member) => ({ state: await this.files.state(reader, scope.org, scope.id),
      goal: row.material.input.goal, loan: row.material.input.loanAmountPaise, role: member.role,
      will: (await reader.get<{ answers: { will?: string } }>(casePath(scope.org, scope.id) + "/heirs/family"))?.answers.will === "YES" }), staff);
    const found = situationsOf({ people: state.people.map(person => ({ alive: person.alive.state, contactStatus: person.contactStatus, minor: person.minor })), reasons: state.result.reasons,
      exceptions: view.exceptions.map(row => row.code), deadName: view.profile.deceasedUnmutated, will, divided: view.spatial?.hissaDemarcated !== false, loanWanted: goal === "borrow" || Boolean(loan) });
    const before = (await this.history(scope)).at(-1);
    const open = [...new Set(state.result.reasons.map(reason => reason.split(":")[0]!))];
    const steps: Step[] = [{ kind: "WORK_LOOKED", codes: open }];
    // Memory: what is new or gone since the last visit.
    if (before) steps.push({ kind: "WORK_CHANGED", codes: [...found.filter(code => !before.situations.includes(code)).map(code => "+" + code), ...before.situations.filter(code => !found.includes(code)).map(code => "-" + code)] });
    const cases = similarCases(found).map(item => item.id);
    steps.push({ kind: "WORK_SEARCHED", codes: cases.map(String) });

    const asked: UpgradeAgentKey[] = [], answers: { key: UpgradeAgentKey; result: Awaited<ReturnType<Ai["ask"]>> }[] = [];
    let why: Work["why"] = [], next = view.next;
    const findings: { agent: string; codes: string[] }[] = [];
    for (let round = 0; round < rounds; round++) {
      let plan: Awaited<ReturnType<Ai["ask"]>>;
      try {
        plan = await this.ask(scope, activity, "case_planner", { situations: found, alreadyAsked: asked, findings });
      } catch (error) { steps.push({ kind: "WORK_STOPPED", codes: [error instanceof LiRAError ? error.code : "AI_PROVIDER_UNAVAILABLE"] }); break; }
      if (!plan.valid) { steps.push({ kind: "WORK_STOPPED", codes: ["AI_ANSWER_REJECTED"] }); break; }
      const output = plan.output as { orderedSteps: Work["why"]; consult: UpgradeAgentKey[] };
      // A model may name a document that does not exist; such a sentence is not shown.
      why = output.orderedSteps.map(row => !view.documents.length && /DOC_\d/.test(row.whyEn + row.whyKn) ? { code: row.code, whyEn: "", whyKn: "" } : row); next = why.length ? why.map(row => row.code) : view.next;
      const wanted = output.consult.filter(key => !asked.includes(key) && this.ai.mayAsk(key, role));
      activity.at(-1)!.codes = wanted;
      steps.push({ kind: "WORK_PLANNED", codes: wanted });
      if (!wanted.length) break;
      for (const key of wanted) {
        asked.push(key);
        const result = await this.ask(scope, activity, key).catch(() => undefined);
        if (!result?.valid) { steps.push({ kind: "WORK_STOPPED", codes: ["AI_PROVIDER_UNAVAILABLE"], agent: key }); continue; }
        const codes = findingsOf(key, result.output);
        answers.push({ key, result }); findings.push({ agent: key, codes });
        steps.push({ kind: "WORK_ASKED", codes, agent: key });
      }
    }

    return this.core.write(scope, request, { roles: staff, match: true, open: true, case: scope.id }, async ctx => {
      const id = this.core.ids();
      ctx.tx.create(casePath(ctx.org, scope.id) + "/agentWork/" + id, { id, at: ctx.now, by: ctx.member.uid, steps, next, why, situations: found, cases, activity } satisfies Work);
      for (const answer of answers) this.ai.keep(ctx, scope.id, answer.key, answer.result);
      const record = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), record);
      this.core.audit(ctx, "AGENT_WORKED", id);
      return { id, status: "AGENT_WORKED", version: record.version };
    });
  }

  /** The morning round: which of my files needs what. Fixed rules only, so it costs no credit. */
  async today(files: { id: string; scope: Scope; goal: string }[]) {
    const rows = [];
    for (const file of files) {
      const view = await this.upgrades.view(file.scope).catch(() => undefined);
      if (view) rows.push({ id: file.id, goal: file.goal, next: view.next[0] ?? "STEP_OFFICE", complete: view.complete });
    }
    return rows;
  }
}
