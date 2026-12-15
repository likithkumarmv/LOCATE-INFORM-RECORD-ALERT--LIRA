import { block, conflict, LiRAError } from "../../packages/contracts/errors.js";
import type { Payment, Person } from "../../packages/contracts/model.js";
import { deskFee, verifyRazorpaySignature, waiverFor } from "../../packages/domain/payments.js";
import type { PaymentsPort } from "../../packages/domain/ports.js";
import { casePath, Core, orgPath, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import { institutionalCharge, type FundingModel } from "../../packages/domain/institutionalPricing.js";
const monthAfter = (period: string) => {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year!, month!, 1)).toISOString().slice(0, 7);
};

// V17: this module must never import outreach, readiness, alerts or files. eslint.config.js enforces it.

/** M9 / B02: one fixed fee per file, paid digitally up front. Payment state is read by nobody who decides outreach. */
export class Payments {
  constructor(readonly core: Core, private readonly provider: PaymentsPort) {}

  /** Record an institutional invoice. A branch is billed once per calendar month. */
  async invoice(scope: Scope, request: WriteInput, input: { model: FundingModel; payerId: string }) {
    return this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      const caseBilling = casePath(ctx.org, scope.id) + "/billing/current";
      if (await ctx.tx.get(caseBilling)) throw conflict("BILLING_ALREADY_ASSIGNED");
      const period = new Date(Date.parse(ctx.now) + 330 * 60_000).toISOString().slice(0, 7);
      const invoiceId = digest([input.model, input.payerId, input.model === "BRANCH" ? period : scope.id]);
      const invoicePath = orgPath(ctx.org) + "/institutionalInvoices/" + invoiceId;
      const existing = await ctx.tx.get(invoicePath);
      const amountPaise = institutionalCharge(input.model, 1).totalPaise;
      if (!existing) ctx.tx.create(invoicePath, { id: invoiceId, model: input.model, payerId: input.payerId, period,
        amountPaise, state: "UNPAID", createdAt: ctx.now });
      if (input.model === "BRANCH") {
        const subscriptionPath = orgPath(ctx.org) + "/billingSubscriptions/" + input.payerId;
        const subscription = await ctx.tx.get<{ active: boolean }>(subscriptionPath);
        if (subscription && !subscription.active) throw conflict("BRANCH_SUBSCRIPTION_STOPPED");
        if (!subscription) ctx.tx.create(subscriptionPath, { id: input.payerId, active: true, startedPeriod: period, nextPeriod: monthAfter(period) });
      }
      ctx.tx.create(caseBilling, { id: "current", invoiceId, model: input.model, payerId: input.payerId,
        familyPaise: 0, period, createdAt: ctx.now });
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "INSTITUTIONAL_INVOICE_RECORDED", invoiceId);
      return { id: invoiceId, status: existing ? "INVOICE_REUSED" : "INVOICE_RECORDED", version: next.version };
    });
  }

  /** The caller schedules this job monthly. Replays and concurrent workers reuse invoice IDs. */
  async renew(org: string) {
    const now = this.core.clock();
    const period = new Date(Date.parse(now) + 330 * 60_000).toISOString().slice(0, 7);
    let after: readonly [string, string] | undefined;
    let created = 0;
    for (;;) {
      const rows = await this.core.store.list<{ id: string; active: boolean; startedPeriod: string }>(orgPath(org) + "/billingSubscriptions", { limit: 100, ...(after ? { after } : {}) });
      for (const subscription of rows) {
        if (!subscription.active || subscription.startedPeriod > period) continue;
        for (;;) {
          const result = await this.core.store.transaction(async tx => {
            const subscriptionPath = orgPath(org) + "/billingSubscriptions/" + subscription.id;
            const current = await tx.get<{ active: boolean; startedPeriod: string; nextPeriod?: string }>(subscriptionPath);
            if (!current?.active) return "done";
            const due = current.nextPeriod ?? monthAfter(current.startedPeriod);
            if (due > period) return "done";
            const id = digest(["BRANCH", subscription.id, due]);
            const path = orgPath(org) + "/institutionalInvoices/" + id;
            const existing = await tx.get(path);
            if (!existing) tx.create(path, { id, model: "BRANCH", payerId: subscription.id, period: due, amountPaise: institutionalCharge("BRANCH", 1).totalPaise, state: "UNPAID", createdAt: now });
            tx.put(subscriptionPath, { ...current, nextPeriod: monthAfter(due) });
            return existing ? "existing" : "created";
          });
          if (result === "done") break;
          if (result === "created") created++;
        }
      }
      if (rows.length < 100) break;
      after = [rows[rows.length - 1]!.id, rows[rows.length - 1]!.id];
    }
    return { ok: true, size: created };
  }

  async billing(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => {
      const assignment = await reader.get<{ invoiceId: string; model: FundingModel; payerId: string; familyPaise: number; period: string }>(casePath(scope.org, scope.id) + "/billing/current");
      const period = new Date(Date.parse(now) + 330 * 60_000).toISOString().slice(0, 7);
      const invoiceId = assignment?.model === "BRANCH" ? digest(["BRANCH", assignment.payerId, period]) : assignment?.invoiceId;
      const invoice = invoiceId ? await reader.get<{ amountPaise: number; state: string; paymentUrl?: string; simulated?: boolean }>(orgPath(scope.org) + "/institutionalInvoices/" + invoiceId) : undefined;
      const subscription = assignment?.model === "BRANCH" ? await reader.get<{ active: boolean }>(orgPath(scope.org) + "/billingSubscriptions/" + assignment.payerId) : undefined;
      return { checkedAt: now, ...(assignment ? { assignment: { ...assignment, invoiceId: invoiceId!, period: assignment.model === "BRANCH" ? period : assignment.period, amountPaise: invoice?.amountPaise ?? institutionalCharge(assignment.model, 1).totalPaise, state: invoice?.state ?? "NOT_GENERATED", ...(invoice?.paymentUrl ? { paymentUrl: invoice.paymentUrl } : {}), ...(invoice?.simulated ? { simulated: true } : {}), ...(subscription ? { subscriptionActive: subscription.active } : {}) } } : {}) };
    }, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]);
  }

  async history(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => {
      const assignment = await reader.get<{ invoiceId: string; model: FundingModel; payerId: string }>(casePath(scope.org, scope.id) + "/billing/current");
      if (!assignment) return { checkedAt: now, items: [] };
      type Invoice = { id: string; model: FundingModel; payerId: string; period: string; amountPaise: number; state: string; simulated?: boolean; paymentUrl?: string };
      const path = orgPath(scope.org) + "/institutionalInvoices";
      const rows: Invoice[] = [];
      if (assignment.model === "PROGRAMME") {
        const invoice = await reader.get<Invoice>(path + "/" + assignment.invoiceId);
        if (invoice) rows.push(invoice);
      } else {
        let after: readonly [string, string] | undefined;
        for (;;) {
          const page = await reader.list<Invoice>(path, { filters: [["payerId", "==", assignment.payerId]], limit: 100, ...(after ? { after } : {}) });
          rows.push(...page.filter(row => row.model === "BRANCH"));
          if (page.length < 100) break;
          after = [page[page.length - 1]!.id, page[page.length - 1]!.id];
        }
      }
      rows.sort((a, b) => b.period.localeCompare(a.period) || a.id.localeCompare(b.id));
      return { checkedAt: now, items: rows.map(row => ({ id: row.id, period: row.period, amountPaise: row.amountPaise, state: row.state, simulated: Boolean(row.simulated), ...(row.paymentUrl ? { paymentUrl: row.paymentUrl } : {}) })) };
    }, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]);
  }

  /** Reserve once before contacting the provider. Unknown outcomes require reconciliation. */
  async collect(scope: Scope, request: WriteInput, requestedId?: string) {
    if (this.provider.provider === "FAKE" && !["EMULATOR", "HOSTED_FIXTURE"].includes(this.core.config.mode)) throw block("PAYMENTS_NOT_CONFIGURED");
    const reserved = await this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, case: scope.id }, async ctx => {
      const assignment = await ctx.tx.get<{ invoiceId: string; model: FundingModel; payerId: string }>(casePath(ctx.org, scope.id) + "/billing/current");
      if (!assignment) throw block("BILLING_NOT_ASSIGNED");
      const period = new Date(Date.parse(ctx.now) + 330 * 60_000).toISOString().slice(0, 7);
      const invoiceId = requestedId ?? (assignment.model === "BRANCH" ? digest(["BRANCH", assignment.payerId, period]) : assignment.invoiceId);
      const path = orgPath(ctx.org) + "/institutionalInvoices/" + invoiceId;
      const invoice = await ctx.tx.get<{ id: string; model: FundingModel; payerId: string; amountPaise: number; state: string }>(path);
      if (invoice && (invoice.model !== assignment.model || invoice.payerId !== assignment.payerId || (assignment.model === "PROGRAMME" && invoiceId !== assignment.invoiceId))) throw block("INVOICE_NOT_IN_SCOPE");
      if (!invoice || invoice.state !== "UNPAID") throw conflict("INVOICE_NOT_UNPAID");
      ctx.tx.put(path, { ...invoice, state: "CREATING" });
      this.core.audit(ctx, "INVOICE_COLLECTION_REQUESTED", invoice.id);
      return { id: invoice.id, status: "INVOICE_CREATING", version: ctx.record!.version };
    });
    const path = orgPath(scope.org) + "/institutionalInvoices/" + reserved.id;
    const invoice = await this.core.store.transaction(async tx => {
      const current = await tx.get<{ id: string; amountPaise: number; state: string }>(path);
      if (!current || current.state !== "CREATING") return undefined;
      tx.put(path, { ...current, state: "SENDING", sendingAt: this.core.clock() });
      return current;
    });
    if (!invoice) return reserved;
    try {
      const link = await this.provider.createLink({ amountPaise: String(invoice.amountPaise), referenceId: invoice.id.slice(0, 32) });
      if (link.url && (!/^https:\/\//.test(link.url) || link.url.length > 2048)) throw new Error("Invalid payment URL");
      await this.core.store.transaction(async tx => {
        const current = await tx.get<typeof invoice>(path);
        if (!current || current.state !== "SENDING") return;
        tx.put(path, { ...current, state: link.paid ? "PAID" : "PENDING", simulated: this.provider.provider === "FAKE" || Boolean(this.provider.simulated), ...(link.url ? { paymentUrl: link.url } : {}) });
        tx.create("institutionalPaymentRefs/" + digest([link.providerRef]), { org: scope.org, invoiceId: invoice.id });
      });
    } catch {
      await this.core.store.transaction(async tx => {
        const current = await tx.get<typeof invoice>(path);
        if (current?.state === "SENDING") tx.put(path, { ...current, state: "UNKNOWN" });
      });
      throw new LiRAError(503, "INVOICE_PROVIDER_OUTCOME_UNKNOWN");
    }
    return reserved;
  }

  /** A central reviewer records the result of an independent provider check. */
  async reconcile(scope: Scope, request: WriteInput, input: { result: "PAID" | "NOT_CREATED"; reference: string; invoiceId?: string }) {
    return this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, case: scope.id }, async ctx => {
      const assignment = await ctx.tx.get<{ invoiceId: string; model: FundingModel; payerId: string }>(casePath(ctx.org, scope.id) + "/billing/current");
      if (!assignment) throw block("BILLING_NOT_ASSIGNED");
      const period = new Date(Date.parse(ctx.now) + 330 * 60_000).toISOString().slice(0, 7);
      const invoiceId = input.invoiceId ?? (assignment.model === "BRANCH" ? digest(["BRANCH", assignment.payerId, period]) : assignment.invoiceId);
      const path = orgPath(ctx.org) + "/institutionalInvoices/" + invoiceId;
      const invoice = await ctx.tx.get<{ id: string; model: FundingModel; payerId: string; state: string; sendingAt?: string }>(path);
      if (invoice && (invoice.model !== assignment.model || invoice.payerId !== assignment.payerId || (assignment.model === "PROGRAMME" && invoiceId !== assignment.invoiceId))) throw block("INVOICE_NOT_IN_SCOPE");
      if (!invoice || !["UNKNOWN", "SENDING"].includes(invoice.state)) throw conflict("INVOICE_RECONCILIATION_NOT_REQUIRED");
      if (invoice.state === "SENDING" && (!invoice.sendingAt || Date.parse(ctx.now) - Date.parse(invoice.sendingAt) < 60_000)) throw conflict("INVOICE_REQUEST_STILL_RUNNING");
      ctx.tx.put(path, { ...invoice, state: input.result === "PAID" ? "PAID" : "UNPAID",
        reconciliationReference: input.reference, reconciledBy: ctx.member.uid, reconciledAt: ctx.now });
      this.core.audit(ctx, "INVOICE_RECONCILED", invoice.id);
      return { id: invoice.id, status: "INVOICE_RECONCILED", version: ctx.record!.version };
    });
  }

  async subscription(scope: Scope, request: WriteInput, active: boolean) {
    return this.core.write(scope, request, { roles: ["CENTRAL_REVIEWER"], match: true, case: scope.id }, async ctx => {
      const assignment = await ctx.tx.get<{ model: FundingModel; payerId: string }>(casePath(ctx.org, scope.id) + "/billing/current");
      if (!assignment || assignment.model !== "BRANCH") throw block("BRANCH_SUBSCRIPTION_REQUIRED");
      const path = orgPath(ctx.org) + "/billingSubscriptions/" + assignment.payerId;
      const subscription = await ctx.tx.get<{ id: string; active: boolean; startedPeriod: string }>(path);
      if (!subscription) throw block("BRANCH_SUBSCRIPTION_REQUIRED");
      const period = new Date(Date.parse(ctx.now) + 330 * 60_000).toISOString().slice(0, 7);
      ctx.tx.put(path, { ...subscription, active, ...(active && !subscription.active ? { nextPeriod: period } : {}), updatedAt: ctx.now });
      this.core.audit(ctx, active ? "SUBSCRIPTION_RESUMED" : "SUBSCRIPTION_STOPPED", assignment.payerId);
      return { id: assignment.payerId, status: active ? "SUBSCRIPTION_ACTIVE" : "SUBSCRIPTION_STOPPED", version: ctx.record!.version };
    });
  }

  async create(scope: Scope, request: WriteInput, input: { bpl?: boolean; heirWatch?: boolean }) {
    // A stand-in provider marks every link PAID, so it can never run against real applicants.
    if (this.provider.provider === "FAKE" && !["EMULATOR", "HOSTED_FIXTURE"].includes(this.core.config.mode)) throw block("PAYMENTS_NOT_CONFIGURED");
    let link: Awaited<ReturnType<PaymentsPort["createLink"]>> | undefined;
    return this.core.write(scope, request, { roles: ["OPERATOR"], match: true, open: true, case: scope.id }, async ctx => {
      const existing = await ctx.tx.list<Payment>(orgPath(ctx.org) + "/payments", { filters: [["caseId", "==", scope.id]], limit: 5 });
      if (existing.some(row => row.state !== "REFUNDED")) throw conflict("PAYMENT_EXISTS");
      const people = await ctx.tx.list<Person>(casePath(ctx.org, scope.id) + "/persons", { limit: 41 });
      const waiver = waiverFor(people.find(person => person.isApplicant), input);
      const id = this.core.ids();
      const amountPaise = deskFee(this.core.config.payments.feePaise);
      if (!waiver && amountPaise !== "0" && !link) {
        // The provider call happens once per request; a retried transaction reuses the link.
        link = await this.provider.createLink({ amountPaise, referenceId: id });
      }
      const state: Payment["state"] = waiver || amountPaise === "0" ? "WAIVED" : link!.paid ? "PAID" : "CREATED";
      const ref = link?.providerRef ?? "waived-" + id;
      const row: Payment = { id, caseId: scope.id, layer: "B02_DESK", amountPaise, provider: this.provider.provider, providerRefHash: digest([ref]), state, ...(waiver ? { waiverReason: waiver } : {}) };
      ctx.tx.create(orgPath(ctx.org) + "/payments/" + id, row);
      ctx.tx.create("paymentRefs/" + row.providerRefHash, { id: row.providerRefHash, org: ctx.org, paymentId: id });
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(casePath(ctx.org, scope.id), next);
      this.core.audit(ctx, "PAYMENT_" + state, id);
      return { id, status: "PAYMENT_" + state, version: next.version };
    });
  }

  async view(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => {
      const rows = await reader.list<Payment>(orgPath(scope.org) + "/payments", { filters: [["caseId", "==", scope.id]], limit: 5 });
      return { checkedAt: now, items: rows.map(row => ({ id: row.id, amountPaise: row.amountPaise, provider: row.provider, state: row.state, ...(row.waiverReason ? { waiverReason: row.waiverReason } : {}) })) };
    }, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]);
  }

  /** Razorpay webhook: signature over the raw body, then the payment moves to PAID. Replays change nothing. */
  async webhook(rawBody: Buffer | undefined, signature: string | undefined, body: { event: string; payload?: { payment_link?: { entity?: { id?: string } } } }) {
    if (!rawBody || !verifyRazorpaySignature(rawBody, signature, this.core.config.payments.webhookSecret)) throw new LiRAError(401, "WEBHOOK_UNVERIFIED");
    const ref = body.payload?.payment_link?.entity?.id;
    if (body.event !== "payment_link.paid" || !ref) return { ok: true };
    await this.core.store.transaction(async tx => {
      const institutional = await tx.get<{ org: string; invoiceId: string }>("institutionalPaymentRefs/" + digest([ref]));
      if (institutional) {
        const path = orgPath(institutional.org) + "/institutionalInvoices/" + institutional.invoiceId;
        const invoice = await tx.get<{ state: string; amountPaise: number }>(path);
        if (invoice?.state === "PENDING") tx.put(path, { ...invoice, state: "PAID" });
        return;
      }
      const pointer = await tx.get<{ org: string; paymentId: string }>("paymentRefs/" + digest([ref]));
      if (!pointer) throw block("PAYMENT_UNKNOWN");
      const path = orgPath(pointer.org) + "/payments/" + pointer.paymentId;
      const row = await tx.get<Payment>(path);
      if (row?.state === "CREATED") tx.put(path, { ...row, state: "PAID" });
    });
    return { ok: true };
  }
}
