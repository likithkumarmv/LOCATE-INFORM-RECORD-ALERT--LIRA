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

