import type { ContactAttempt, LedgerEntry, Person } from "../../packages/contracts/model.js";
import { ledgerRates } from "../../packages/domain/payments.js";
import { casePath, Core, orgPath, type Scope, type WriteInput } from "./core.js";

/**
 * M9 / B05: what the neutral fund owes operators for verified outreach work. Entries are derived from attempts and never
 * feed back into them. The applicant is charged only the B02 desk fee (in payments.ts), so every entry here is neutral-fund.
 */
export class Ledger {
  constructor(readonly core: Core) {}

  /** Idempotent: an entry's id is built from the attempt, so running it twice adds nothing. */
  async accrue(scope: Scope, request: WriteInput) {
    return this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, case: scope.id }, async ctx => {
      const attempts = await ctx.tx.list<ContactAttempt>(casePath(ctx.org, scope.id) + "/attempts", { limit: 500 });
      const people = await ctx.tx.list<Person>(casePath(ctx.org, scope.id) + "/persons", { limit: 41 });
      const entries: LedgerEntry[] = [];
      for (const attempt of attempts) {
        if (attempt.visit?.heirCodeOk && attempt.outcome !== "VISIT_NOT_FOUND") {
          entries.push({ id: "visit-" + attempt.id, payer: "NEUTRAL_FUND", operatorUid: attempt.visit.operatorUid, kind: "VERIFIED_VISIT", amountPaise: String(ledgerRates.VERIFIED_VISIT), attemptId: attempt.id });
        }
        if (attempt.channel === "LETTER") entries.push({ id: "letter-" + attempt.id, payer: "NEUTRAL_FUND", kind: "LETTER", amountPaise: String(ledgerRates.LETTER), attemptId: attempt.id });
        if (attempt.channel === "OPERATOR_CALL") entries.push({ id: "escalation-" + attempt.id, payer: "NEUTRAL_FUND", kind: "ESCALATION", amountPaise: String(ledgerRates.ESCALATION), attemptId: attempt.id });
      }
      // The bonus goes to the operator whose verified visit led to the heir hearing, once per heir.
      for (const person of people.filter(row => row.heardAt)) {
        const visit = attempts.find(row => row.personId === person.id && row.visit?.heirCodeOk);
        if (visit?.visit) entries.push({ id: "bonus-" + person.id, payer: "NEUTRAL_FUND", operatorUid: visit.visit.operatorUid, kind: "HEIR_REACHED_BONUS", amountPaise: String(ledgerRates.HEIR_REACHED_BONUS), attemptId: visit.id });
      }
      let added = 0;
      for (const entry of entries) {
        const path = orgPath(ctx.org) + "/ledger/" + scope.id + "-" + entry.id;
        if (await ctx.tx.get(path)) continue;
        ctx.tx.create(path, { ...entry, id: scope.id + "-" + entry.id, caseId: scope.id, createdAt: ctx.now });
        added++;
      }
      this.core.audit(ctx, "LEDGER_ACCRUED", String(added));
      return { id: scope.id, status: "LEDGER_ACCRUED", count: added };
    });
  }

  async view(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => {
      const rows = await reader.list<LedgerEntry & { caseId: string }>(orgPath(scope.org) + "/ledger", { filters: [["caseId", "==", scope.id]], limit: 500 });
      const totals: Record<string, string> = {};
      for (const row of rows) totals[row.operatorUid ?? "NEUTRAL"] = String(BigInt(totals[row.operatorUid ?? "NEUTRAL"] ?? "0") + BigInt(row.amountPaise));
      return { checkedAt: now, totals: Object.entries(totals).map(([operator, amountPaise]) => ({ operator, amountPaise })),
        items: rows.map(row => ({ id: row.id, payer: row.payer, kind: row.kind, amountPaise: row.amountPaise, ...(row.operatorUid ? { operatorUid: row.operatorUid } : {}) })) };
    }, ["CENTRAL_REVIEWER"]);
  }
}
