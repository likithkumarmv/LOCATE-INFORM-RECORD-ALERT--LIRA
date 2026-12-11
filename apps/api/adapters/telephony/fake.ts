import { timingSafeEqual } from "node:crypto";
import type { TelephonyPort } from "../../../../packages/domain/ports.js";

export interface FakeCall { attemptToken: string; to: string; scriptVersion: string; providerRef: string }
export interface FakeSms { attemptToken: string; to: string; templateId: string; vars: Record<string, string>; providerRef: string }

/** EMULATOR/CI telephony: records what would have been sent; `apps/mock-phone` plays the heirs. */
export class FakeTelephony implements TelephonyPort {
  readonly provider = "FAKE" as const;
  readonly calls: FakeCall[] = [];
  readonly sms: FakeSms[] = [];
  private n = 0;
  constructor(private readonly webhookToken: string) {}
  async startCall(input: { attemptToken: string; to: string; scriptVersion: string }) {
    const providerRef = "fake-call-" + ++this.n;
    this.calls.push({ ...input, providerRef });
    return { providerRef };
  }
  async sendSms(input: { templateId: string; vars: Record<string, string>; to: string; attemptToken: string }) {
    const providerRef = "fake-sms-" + ++this.n;
    this.sms.push({ ...input, providerRef });
    return { providerRef };
  }
  verifyWebhook(headers: Record<string, string | string[] | undefined>) {
    const given = Buffer.from(String(headers["x-lira-webhook-token"] ?? ""));
    const expected = Buffer.from(this.webhookToken);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}
