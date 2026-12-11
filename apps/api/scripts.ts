import { block, conflict, hidden } from "../../packages/contracts/errors.js";
import type { Role } from "../../packages/contracts/model.js";
import { secondHumanOk } from "../../packages/domain/invariants.js";
import { scriptLint, type IntendedUse } from "../../packages/domain/scriptLint.js";
import { Core, orgPath, type Identity, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { AiGateway } from "./ai/gateway.js";

export interface ScriptInput { scriptId: string; lang: "kn" | "en"; channel: "SMS" | "IVR"; intendedUse: IntendedUse; text: string }
interface Version extends ScriptInput { id: string; version: number; state: "STAGED" | "REJECTED_BY_LINT" | "PUBLISHED"; textSha: string; violations: { code: string; detail: string }[];
  aiWarnings: { code: string; detail: string }[]; stagedBy: string; stagedAt: string; publishedBy?: string; publishedAt?: string }
const reviewers: Role[] = ["CENTRAL_REVIEWER", "SAFETY_LEAD"];

/**
 * V4: calls and SMS only use reviewed templates. One central reviewer stages a template and the deterministic lint runs;
 * a different reviewer publishes it. The AI script checker can add warnings but never overrides the lint.
 */
export class Scripts {
  constructor(readonly core: Core, private readonly gateway: AiGateway) {}

  private versions(org: string, scriptId: string) { return orgPath(org) + "/scripts/" + scriptId + "/versions"; }

  async stage(identity: Identity, request: WriteInput, input: ScriptInput) {
    const lint = scriptLint(input);
    let aiWarnings: Version["aiWarnings"] = [];
    if (lint.ok) {
      try {
        const checked = await this.gateway.call("script_checker", { org: identity.org, caseId: "script-" + input.scriptId },
          { templateId: input.scriptId, lang: input.lang, text: input.text, intendedUse: input.intendedUse });
        aiWarnings = checked.output?.violations ?? [];
      } catch { /* the AI check is a second opinion; the lint above is the gate */ }
    }
    return this.core.write(identity, request, { roles: ["CENTRAL_REVIEWER"] }, async ctx => {
      const previous = await ctx.tx.list<Version>(this.versions(ctx.org, input.scriptId), { limit: 200 });
      const version = previous.length + 1;
      const row: Version = { ...input, id: "v" + version, version, state: lint.ok ? "STAGED" : "REJECTED_BY_LINT", textSha: digest([input.text]), violations: lint.violations,
        aiWarnings, stagedBy: ctx.member.uid, stagedAt: ctx.now };
      ctx.tx.create(this.versions(ctx.org, input.scriptId) + "/" + row.id, row);
      this.core.audit(ctx, "SCRIPT_" + row.state, input.scriptId + ":" + row.id);
      return { id: input.scriptId + "-" + row.id, status: lint.ok ? "SCRIPT_STAGED" : "SCRIPT_REJECTED_BY_LINT", count: lint.violations.length };
    });
  }

  async publish(identity: Identity, request: WriteInput, scriptId: string, version: number) {
    return this.core.write(identity, request, { roles: reviewers }, async ctx => {
      const path = this.versions(ctx.org, scriptId) + "/v" + version;
      const row = await ctx.tx.get<Version>(path);
      if (!row) throw hidden();
      if (row.state === "PUBLISHED") throw conflict("SCRIPT_ALREADY_PUBLISHED");
      if (row.state !== "STAGED") throw block("SCRIPT_NOT_STAGED");
      if (!secondHumanOk(row.stagedBy, ctx.member.uid)) throw block("SECOND_PERSON_REQUIRED");
      // The lint is authoritative: re-run it at publish so a changed rule set cannot let an old template through.
      if (!scriptLint(row).ok) throw block("SCRIPT_LINT_FAILED");
      ctx.tx.put(path, { ...row, state: "PUBLISHED", publishedBy: ctx.member.uid, publishedAt: ctx.now });
      ctx.tx.put(orgPath(ctx.org) + "/scripts/" + scriptId, { id: scriptId, published: version });
      this.core.audit(ctx, "SCRIPT_PUBLISHED", scriptId + ":v" + version);
      return { id: scriptId + "-v" + version, status: "SCRIPT_PUBLISHED" };
    });
  }

  async list(org: string) {
    const heads = await this.core.store.list<{ id: string; published: number }>(orgPath(org) + "/scripts", { limit: 200 });
    const items = [];
    for (const head of heads.filter(row => row.published)) {
      const row = await this.core.store.get<Version>(this.versions(org, head.id) + "/v" + head.published);
      if (row) items.push({ scriptId: row.scriptId, version: row.version, lang: row.lang, channel: row.channel, intendedUse: row.intendedUse, textSha: row.textSha, publishedAt: row.publishedAt! });
    }
    return { items };
  }
}
