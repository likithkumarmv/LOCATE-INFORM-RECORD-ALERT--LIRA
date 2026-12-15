import { LiRAError } from "../../../packages/contracts/errors.js";
import type { PaymentsPort } from "../../../packages/domain/ports.js";

/** EMULATOR/CI: every link is paid at once. */
export class FakePayments implements PaymentsPort {
  readonly provider = "FAKE" as const;
  private n = 0;
  async createLink(input: { amountPaise: string; referenceId: string }) {
    void input;
    return { providerRef: "fake-pay-" + ++this.n, paid: true };
  }
}

/** Razorpay payment links. Built only when the payments gate passes (spec 9.3); never constructed by the default app. */
export class RazorpayPayments implements PaymentsPort {
  readonly provider = "RAZORPAY" as const;
  constructor(private readonly keyId: string, private readonly keySecret: string, private readonly request: typeof fetch = fetch, readonly simulated = false) {}
  async createLink(input: { amountPaise: string; referenceId: string }) {
    const response = await this.request("https://api.razorpay.com/v1/payment_links", { method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", authorization: "Basic " + Buffer.from(this.keyId + ":" + this.keySecret).toString("base64") },
      body: JSON.stringify({ amount: Number(input.amountPaise), currency: "INR", reference_id: input.referenceId, upi_link: true, notify: { sms: false, email: false } }) });
    if (!response.ok) { await response.body?.cancel(); throw new LiRAError(503, "PAYMENT_PROVIDER_UNAVAILABLE"); }
    const body = await response.json() as { id?: string; short_url?: string };
    if (!body.id) throw new LiRAError(503, "PAYMENT_PROVIDER_UNAVAILABLE");
    return { providerRef: body.id, ...(body.short_url ? { url: body.short_url } : {}), paid: false };
  }
}
