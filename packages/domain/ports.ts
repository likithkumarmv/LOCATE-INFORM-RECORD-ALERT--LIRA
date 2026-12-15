import type { Goal, Question } from "../contracts/model.js";

export interface SyntheticModel {
  readonly engine?: "GEMINI" | "LYZR";
  propose(input: { fixtureId: string; goal: Goal }, signal: AbortSignal): Promise<unknown>;
}
export interface JurisdictionConnector {
  readonly type: "AUTHORIZED_SOURCE";
  verify(input: { localityCode: string; approvedReference: string; scopeGrant: string }, signal: AbortSignal):
    Promise<{ availability: "AVAILABLE" | "UNAVAILABLE" | "CONFLICT"; checkedAt: string; sourceVersion?: string }>;
}
export interface LenderDirectory {
  lookup(input: { lenderCode: string; productCode: string; localityCode: string; scopeGrant: string }, signal: AbortSignal):
    Promise<{ sourceRef: string; validUntil: string } | null>;
}
export interface AuthorizedEffectPort {
  submit(input: { approvalId: string; questionCode: Question; approvedRecipient: string; exactDigest: string }, signal: AbortSignal):
    Promise<{ state: "PENDING" | "UNKNOWN_RESULT" | "ACKNOWLEDGED"; partnerRef?: string }>;
  reconcile(approvalId: string, signal: AbortSignal): Promise<{ state: "UNKNOWN_RESULT" | "ACKNOWLEDGED"; partnerRef?: string }>;
}
export interface AgreedNotifications {
  publish(input: { approvalId: string; optInScope: string; messageCode: string }, signal: AbortSignal): Promise<{ reference: string }>;
}


/** Contact vault keys: AES-256-GCM sealing under a KMS-wrapped key, and a peppered HMAC for lookups (spec 10). */
export interface ContactKeys {
  readonly kind: "FAKE" | "KMS";
  seal(plain: string): Promise<string>;
  open(sealed: string): Promise<string>;
  lookup(normalized: string): Promise<string>;
}

/** Telephony and SMS (spec 7.2). Numbers are passed in only at the moment of sending; adapters must never log them. */
export interface TelephonyPort {
  readonly provider: "FAKE" | "EXOTEL" | "PLIVO";
  startCall(input: { attemptToken: string; to: string; scriptVersion: string; language?: string }): Promise<{ providerRef: string }>;
  sendSms(input: { templateId: string; vars: Record<string, string>; to: string; attemptToken: string }): Promise<{ providerRef: string }>;
  /** False when this provider cannot text: nothing is then recorded as sent. */
  readonly sendsSms?: boolean;
  canSendSms?(templateId: string): boolean;
  verifyWebhook(headers: Record<string, string | string[] | undefined>): boolean;
  /** Rings a number and reads a sign-in code. Only a real phone provider has it. */
  speakCode?(to: string, code: string): Promise<void>;
}
/** Cloud Tasks stand-in: deliver `task` to the internal task route at or after `at`. */
export interface TaskQueue {
  readonly kind: "FAKE" | "CLOUD_TASKS";
  enqueue(task: { kind: "LADDER" | "CALLBACK"; org: string; caseId: string; personId: string; attemptId?: string; at: string }): Promise<void>;
}

/** Signs transparency-log tree heads. Hosted: Cloud KMS asymmetric EC P-256 (operators cannot sign, PRD 7.2). */
export interface LogSigner {
  readonly kind: "FAKE" | "KMS";
  readonly keyVersion: string;
  sign(message: string): Promise<string>;
  publicKeyPem(): string;
}

/** B02 payment links. Nothing here knows about heirs or outreach (V17). */
export interface PaymentsPort {
  readonly provider: "FAKE" | "RAZORPAY";
  readonly simulated?: boolean;
  createLink(input: { amountPaise: string; referenceId: string }): Promise<{ providerRef: string; url?: string; paid: boolean }>;
}
