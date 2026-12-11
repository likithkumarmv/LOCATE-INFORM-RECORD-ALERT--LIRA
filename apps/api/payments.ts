import { block, conflict, LiRAError } from "../../packages/contracts/errors.js";
import type { Payment, Person } from "../../packages/contracts/model.js";
import { deskFee, verifyRazorpaySignature, waiverFor } from "../../packages/domain/payments.js";
import type { PaymentsPort } from "../../packages/domain/ports.js";
import { casePath, Core, orgPath, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";

// V17: this module must never import outreach, readiness, alerts or files. eslint.config.js enforces it.

/** M9 / B02: one fixed fee per file, paid digitally up front. Payment state is read by nobody who decides outreach. */
export class Payments {
  constructor(readonly core: Core, private readonly provider: PaymentsPort) {}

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
      const pointer = await tx.get<{ org: string; paymentId: string }>("paymentRefs/" + digest([ref]));
      if (!pointer) throw block("PAYMENT_UNKNOWN");
      const path = orgPath(pointer.org) + "/payments/" + pointer.paymentId;
      const row = await tx.get<Payment>(path);
      if (row?.state === "CREATED") tx.put(path, { ...row, state: "PAID" });
    });
    return { ok: true };
  }
}
