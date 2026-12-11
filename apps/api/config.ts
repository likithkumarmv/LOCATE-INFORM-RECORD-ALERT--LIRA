import { defaultLadder, type LadderSettings } from "../../packages/domain/outreach.js";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { Contact, Help } from "../../packages/contracts/model.js";
import { dateIsReal } from "../../packages/domain/policy.js";

export type Mode = "EMULATOR" | "HOSTED_FIXTURE" | "AUTHORIZED_DESK";
export interface Config {
  mode: Mode; projectId: string; host: string; port: number;
  hosts: string[]; origins: string[]; cursorSecret: string;
  raw: boolean; reports: boolean; numeric: boolean; sandbox: boolean; gemini: boolean;
  geminiKey?: string; geminiModel?: string; desk?: DeskApproval;
  lyzr?: { apiKey: string; agentId: string; callLimit: number };
  webhookToken: string; ladder: LadderSettings;
}
interface DeskApproval {
  projectId: string; orgId: string; packDiscriminator: string; reference: string; reviewedBy: string;
  validUntil: string; retainWorkingDays: number; retainAuditDays: number;
  localCustodyApproved: true; documentEgressBlocked: true; publicHelp: Help;
}
const loopback = /^(127\.0\.0\.1|localhost|\[::1\])(?::[1-9]\d{0,4})?$/i;
const emulatorHost = /^127\.0\.0\.1:[1-9]\d{0,4}$/;
const id = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/;
const validCode = (value: unknown) => typeof value === "string" && id.test(value);
const split = (value?: string) => value?.split(",").map(item => item.trim()).filter(Boolean) ?? [];
function fail(message: string): never { throw new Error(message); }

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = env.LIRA_MODE ?? "EMULATOR";
  if (mode !== "EMULATOR" && mode !== "HOSTED_FIXTURE" && mode !== "AUTHORIZED_DESK") fail("Invalid API runtime mode");
  const flag = (key: string, fallback = false) => {
    const value = env[key];
    if (value === undefined) return fallback;
    if (value !== "true" && value !== "false") fail("Invalid boolean feature flag: " + key);
    return value === "true";
  };
  if (flag("ENABLE_REAL_CONNECTORS") || flag("ENABLE_PAID_INTEGRATIONS")) fail("Live connectors and paid integrations are disabled");
  for (const key of ["FIRESTORE_HOST", "GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT", "CLOUDSDK_API_ENDPOINT_OVERRIDES_FIRESTORE", "FIREBASE_CONFIG", "GOOGLE_CLOUD_QUOTA_PROJECT"]) {
    if (env[key]) fail("Unexpected project or endpoint setting: " + key);
  }
  const gemini = flag("ENABLE_GEMINI_FIXTURES");
  if (gemini && (mode !== "HOSTED_FIXTURE" || env.LIRA_GEMINI_APPROVED_FREE_TIER !== "true" || !env.GEMINI_API_KEY || !/^gemini-[a-z0-9.-]{2,60}$/.test(env.GEMINI_MODEL ?? ""))) fail("Gemini requires hosted synthetic scope and pinned model");
  let lyzr: Config["lyzr"];
  if (flag("ENABLE_LYZR_FIXTURES")) {
    const callLimit = Number(env.LIRA_LYZR_MAX_CALLS ?? "3");
    if (mode !== "EMULATOR" || (env.CI && env.CI !== "false") || gemini || !flag("LIRA_LYZR_CREDITS_APPROVED") ||
      !env.LIRA_LYZR_API_KEY || !/^[a-f0-9]{24}$/i.test(env.LIRA_LYZR_AGENT_ID ?? "") ||
      !Number.isInteger(callLimit) || callLimit < 1 || callLimit > 5) {
      fail("Lyzr requires an explicitly approved local synthetic demo, agent ID, secret and a request cap from 1 to 5");
    }
    lyzr = { apiKey: env.LIRA_LYZR_API_KEY, agentId: env.LIRA_LYZR_AGENT_ID!, callLimit };
  }
  const projectId = env.FIREBASE_PROJECT_ID ?? (mode === "EMULATOR" ? "demo-lira" : "");
  const host = env.LIRA_HOST ?? "127.0.0.1";
  const port = Number(env.LIRA_PORT ?? "4312");
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail("Invalid API port");
  const hosts = split(env.LIRA_HOST_ALLOWLIST);
  const origins = split(env.LIRA_ORIGIN_ALLOWLIST);
  if (mode === "EMULATOR") {
    if (projectId !== "demo-lira" || !emulatorHost.test(env.FIREBASE_AUTH_EMULATOR_HOST ?? "") ||
      !emulatorHost.test(env.FIRESTORE_EMULATOR_HOST ?? "") || env.GOOGLE_APPLICATION_CREDENTIALS) fail("Emulator requires demo-lira, loopback emulators and no ADC");
  } else {
    if ((env.CI && env.CI !== "false") || env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST ||
      !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) || projectId.startsWith("demo-") ||
      env.LIRA_APPROVED_PROJECT_ID !== projectId || Buffer.byteLength(env.LIRA_CURSOR_SECRET ?? "") < 32) fail("Cloud profile requires approved Firebase project and cursor secret, outside CI");
  }
  if (mode !== "HOSTED_FIXTURE" && (host !== "127.0.0.1" || hosts.some(item => !loopback.test(item)) ||
    origins.some(item => !item.startsWith("http://") || !loopback.test(item.slice(7))))) fail("Desk accepts loopback hosts and origins only");
  const raw = flag("ENABLE_RAW_UPLOADS", mode !== "HOSTED_FIXTURE");
  if (mode === "HOSTED_FIXTURE" && (raw || !hosts.length || hosts.some(item => !/^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(item)) ||
    origins.some(item => !/^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(item)))) fail("Hosted mode requires an ingress host allowlist, HTTPS origins and fixture-only input");
  let desk: DeskApproval | undefined;
  if (mode === "AUTHORIZED_DESK") {
    try {
      const path = env.LIRA_APPROVED_DESK_CONFIG ?? "";
      if (!isAbsolute(path)) fail("Desk configuration must be a reviewed absolute file path");
      desk = JSON.parse(readFileSync(path, "utf8")) as DeskApproval;
      if (desk.projectId !== projectId || !validCode(desk.orgId) || !validCode(desk.packDiscriminator) || !validCode(desk.reference) || !validCode(desk.reviewedBy) ||
        !dateIsReal(desk.validUntil) || desk.validUntil < new Date().toISOString().slice(0, 10) ||
        desk.localCustodyApproved !== true || desk.documentEgressBlocked !== true ||
        !Number.isInteger(desk.retainWorkingDays) || desk.retainWorkingDays < 1 || desk.retainWorkingDays > 365 ||
        !Number.isInteger(desk.retainAuditDays) || desk.retainAuditDays < 1 || desk.retainAuditDays > 730) fail("Invalid desk authorization");
      const help = desk.publicHelp;
      const contact = (value: Contact) => [value.name, value.walkIn, value.hours].every(text => typeof text === "string" && text.trim() && text.length <= 500);
      if (!help || help.synthetic !== false || !validCode(help.locality) || !validCode(help.version) || !dateIsReal(help.checkedOn) ||
        !dateIsReal(help.validUntil) || help.validUntil < help.checkedOn ||
        !["en", "kn"].every(locale => {
          const lang = locale as "en" | "kn";
          return contact(help.primary[lang]) && contact(help.alternate[lang]) && help.primary[lang].walkIn !== help.alternate[lang].walkIn;
        })) fail("Invalid public walk-in scope");
    } catch { fail("Authorized desk requires reviewed host scope, retention and approval configuration"); }
  }
  for (const [key, fake] of [["LIRA_TELEPHONY_PROVIDER", "FAKE"], ["LIRA_VOICE_PROVIDER", "FAKE"], ["LIRA_PAYMENTS_PROVIDER", "FAKE"]] as const) {
    if ((env[key] ?? fake) !== fake) fail("Live provider is gated and not enabled in this build: " + key);
  }
  const window = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(env.LIRA_PUSH_CALL_WINDOW ?? "10:00-19:00");
  const maxSms = Number(env.LIRA_PRECONSENT_MAX_SMS ?? "1"), maxCalls = Number(env.LIRA_PRECONSENT_MAX_CALLS ?? "2");
  // V9 is a ceiling: configuration may tighten the pre-consent cap but never raise it.
  if (!window || ![maxSms, maxCalls].every(Number.isInteger) || maxSms < 0 || maxSms > 1 || maxCalls < 0 || maxCalls > 2) fail("Invalid outreach ladder settings");
  const pushWindow: [number, number] = [Number(window[1]) * 60 + Number(window[2]), Number(window[3]) * 60 + Number(window[4])];
  if (pushWindow[0] >= pushWindow[1]) fail("Invalid outreach ladder settings");
  // shortcut: hosted modes get an unusable random token until the telephony gate (M10) requires a reviewed secret.
  const webhookToken = env.LIRA_WEBHOOK_PATH_TOKEN ?? (mode === "EMULATOR" ? "emulator-webhook-token-0000000000000000" : randomBytes(32).toString("hex"));
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(webhookToken)) fail("Webhook token must be a 32 to 128 character secret");
  return {
    mode, projectId, host, port, hosts, origins, desk, lyzr, webhookToken,
    ladder: { ...defaultLadder, pushWindow, maxSms, maxCalls },
    cursorSecret: env.LIRA_CURSOR_SECRET || randomBytes(32).toString("hex"),
    raw, reports: flag("ENABLE_REPORT_RELEASE", true), numeric: flag("ENABLE_VALUATION_NUMBERS", true),
    sandbox: flag("ENABLE_SANDBOX", mode !== "AUTHORIZED_DESK") && mode !== "AUTHORIZED_DESK",
    gemini, geminiKey: gemini ? env.GEMINI_API_KEY : undefined, geminiModel: gemini ? env.GEMINI_MODEL : undefined,
  };
}
export const loopbackHost = (host: string) => loopback.test(host);
export const loopbackPeer = (ip: string) => ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";

