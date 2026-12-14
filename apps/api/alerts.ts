import { block } from "../../packages/contracts/errors.js";
import type { AlertDelivery, Person, Watch } from "../../packages/contracts/model.js";
import { alertVars, outcomeDiff, templateFor, watchKindFor, type OfficialKind } from "../../packages/domain/alerts.js";
import { canonical } from "../../packages/domain/statements.js";
import { casePath, Core, orgPath, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { Outreach } from "./outreach.js";
import type { Statements } from "./statements.js";
import type { TransLog } from "./translog.js";

export interface OfficialAlertInput {
  kind: OfficialKind; officialDateText: string;
  outcomeTokens?: string[]; unlistedInOutcome?: number;
  /** I09: the name exactly as printed on the public notice; only for OFFICIAL_NOTICE_DATE. */
  noticeName?: string;
}
type Rules = { contactList: { personId: string; token: string }[] };
const channelOf = { SMS_INFO: "SMS", LETTER: "LETTER", OPERATOR_CALL: "CALL" } as const;

/** M6: every listed heir watches the parcel; a reviewed official event reaches all of them at the same moment. */
export class Alerts {
  constructor(readonly core: Core, private readonly outreach: Outreach, private readonly log: TransLog, private readonly statements: Statements) {}

  private watchPath(org: string, caseId: string, personId: string) { return orgPath(org) + "/watches/" + caseId + "-" + personId; }

  /** A02: one watch per listed heir, for stage, name and charge changes. Re-running adds heirs added since. */
  async watchAll(scope: Scope, request: WriteInput) {
    return this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      const rules = await ctx.tx.get<Rules>(casePath(ctx.org, scope.id) + "/heirs/rules");
      if (!rules) throw block("RULES_REQUIRED");
      let added = 0;
      for (const { personId } of rules.contactList) {
        const path = this.watchPath(ctx.org, scope.id, personId);
        if (await ctx.tx.get(path)) continue;
        ctx.tx.create(path, { id: scope.id + "-" + personId, caseId: scope.id, parcelId: scope.id, personId, kinds: ["STAGE", "NAME", "CHARGE"],
          createdBy: "FILE", active: true } satisfies Watch & { caseId: string });
        added++;
      }
      const next = { ...ctx.record!, stage: ctx.record!.stage === "SUBMITTED_TO_VA" ? "WATCHING" as const : ctx.record!.stage, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "WATCHES_CREATED", String(added));
      return { id: scope.id, status: "WATCHING", version: next.version, count: added };
    });
  }

  /**
   * A05/A06/A09/A13: a reviewer enters what the official paper says. Every watcher is told at the same moment with the
   * printed date only (V12); protected heirs are told by central staff, never by SMS (V8). An outcome that leaves out a
   * listed heir is logged as an OUTCOME_DIFF leaf and every heir hears about it.
   */
  async official(scope: Scope, request: WriteInput, input: OfficialAlertInput) {
    let sends: (() => Promise<void>)[] = [];
    const receipt = await this.core.write(scope, request, { roles: ["REVIEWER"], match: true, case: scope.id }, async ctx => {
      sends = [];
      const vars = alertVars(input.officialDateText);
      const watchKind = watchKindFor[input.kind];
      const watches = (await ctx.tx.list<Watch & { caseId: string }>(orgPath(ctx.org) + "/watches", { filters: [["caseId", "==", scope.id]], limit: 41 }))
        .filter(row => row.active && row.kinds.includes(watchKind));
      if (!watches.length) throw block("NO_WATCHERS");
      const id = this.core.ids();
      let template = templateFor[input.kind];
      let diff: ReturnType<typeof outcomeDiff> | undefined;
      if (input.kind === "BHOOMI_OUTCOME") {
        const rules = await ctx.tx.get<Rules>(casePath(ctx.org, scope.id) + "/heirs/rules");
        diff = outcomeDiff(rules?.contactList.map(row => row.token) ?? [], input.outcomeTokens ?? [], input.unlistedInOutcome ?? 0);
        if (diff.differs) {
          template = templateFor.OUTCOME_DIFF;
          await this.log.append(ctx.tx, ctx.org, "OUTCOME_DIFF", await this.statements.caseHash(ctx.org, scope.id),
            canonical({ caseId: scope.id, alertId: id, officialDate: vars.officialDate, missing: diff.missing, unlistedInOutcome: diff.unlistedInOutcome }), ctx.now);
        }
      }
      const people = new Map((await ctx.tx.list<Person>(casePath(ctx.org, scope.id) + "/persons", { limit: 41 })).map(row => [row.id, row]));
      const told = await this.outreach.notifyAll(ctx.tx, ctx.org, scope.id, template, vars, ctx.now, new Set(watches.map(row => row.personId)));
      sends = told.sends;
      for (const watch of watches) {
        const channel = told.channels[watch.personId];
        if (!channel) continue;
        const delivery: AlertDelivery = { id: id + "-" + watch.personId, watchId: watch.id, personId: watch.personId, template, officialDateText: vars.officialDate,
          channel: channelOf[channel], ...(told.attemptIds[watch.personId] ? { attemptId: told.attemptIds[watch.personId] } : {}),
          state: people.get(watch.personId)?.protected ? "SUPPRESSED_PROTECTED" : "QUEUED", createdAt: ctx.now };
        ctx.tx.create(orgPath(ctx.org) + "/alertOutbox/" + delivery.id, { ...delivery, caseId: scope.id });
      }
      ctx.tx.create(casePath(ctx.org, scope.id) + "/officialAlerts/" + id, { id, kind: input.kind, officialDateText: vars.officialDate, by: ctx.member.uid, at: ctx.now,
        ...(diff ? { missing: diff.missing, unlistedInOutcome: diff.unlistedInOutcome } : {}) });
      if (input.kind === "OFFICIAL_NOTICE_DATE" && input.noticeName) {
        ctx.tx.put("publicIndex/" + digest([ctx.org, scope.id]).slice(0, 24), { id: digest([ctx.org, scope.id]).slice(0, 24),
          deceasedName: input.noticeName.trim(), village: ctx.record!.material.input.locality, noticeDate: vars.officialDate, org: ctx.org });
      }
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now, ...(input.kind === "BHOOMI_OUTCOME" ? { mutationCertifiedAt: ctx.now } : {}) };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "OFFICIAL_ALERT_SENT", id);
      return { id, status: diff?.differs ? "OUTCOME_DIFFERS" : "ALERTS_QUEUED", version: next.version, count: watches.length };
    });
    for (const send of sends) await send();
    return receipt;
  }

  async outbox(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => {
      const rows = await reader.list<AlertDelivery & { watchId: string }>(orgPath(scope.org) + "/alertOutbox", { limit: 500 });
      const mine = rows.filter(row => row.watchId.startsWith(scope.id + "-"));
      return { checkedAt: now, items: mine.map(row => ({ id: row.id, personId: row.personId, template: row.template, channel: row.channel, state: row.state,
        officialDateText: row.officialDateText, createdAt: row.createdAt })) };
    }, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"]);
  }

  /** I09: public case index. Deceased name as printed on the notice, village and notice date; never heir data. */
  async publicIndex(village: string, q?: string) {
    const rows = await this.core.store.list<{ deceasedName: string; village: string; noticeDate: string }>("publicIndex", { filters: [["village", "==", village]], limit: 200 });
    const needle = q?.trim().toLowerCase();
    const items = rows.filter(row => !needle || row.deceasedName.toLowerCase().includes(needle))
      .map(row => ({ deceasedName: row.deceasedName, village: row.village, noticeDate: row.noticeDate }));
    return { items: items.slice(0, 50) };
  }
}
