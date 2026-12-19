import { defaultLadder, type LadderSettings } from "../../packages/domain/outreach.js";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { Contact, Help } from "../../packages/contracts/model.js";
import type { AgentKey } from "../../packages/contracts/aiSchemas.js";
import type { UpgradeAgentKey } from "../../packages/contracts/upgradeAgents.js";
import { normalizeNumber } from "../../packages/domain/numberProvenance.js";
import { dateIsReal } from "../../packages/domain/policy.js";

export type Mode = "EMULATOR" | "HOSTED_FIXTURE" | "FIELD_DISCOVERY" | "AUTHORIZED_DESK";
/** Real applicants' data: FIELD_DISCOVERY (20-30 cases, operator-led) and AUTHORIZED_DESK (pilot). */
export const realData = (mode: Mode) => mode === "FIELD_DISCOVERY" || mode === "AUTHORIZED_DESK";
export interface Config {
  mode: Mode; projectId: string; host: string; port: number;
  hosts: string[]; origins: string[]; cursorSecret: string;
  raw: boolean; reports: boolean; numeric: boolean; sandbox: boolean; gemini: boolean;
  geminiKey?: string; geminiModel?: string; desk?: DeskApproval;
  ocr?: { apiKey: string; model: string }; upi?: { vpa: string; payee: string }; testPayBase?: string; speakKey?: string; neo4j?: { uri: string; user: string; password: string; database: string }; requireRetainer?: boolean; superflow?: { url: string; secret: string }; callbackSecret?: string; cronSecret?: string;
  lyzr?: { apiKey: string; agentId: string; callLimit: number };
  /** Real calls through Bolna, to listed numbers only, never in a mode that holds real applicants. */
  bolna?: { apiKey: string; agentId: string; allowed: string[] };
  fastDemoCalls?: boolean;
  /** Real calls through Twilio, under the same limits as Bolna; Twilio calls back on publicUrl. */
  twilio?: { accountSid: string; authToken: string; from: string; allowed: string[]; publicUrl: string; smsTemplates?: Record<string, { contentSid: string; variables?: Record<string, string> }>; sarvamKey?: string };
  webhookToken: string; ladder: LadderSettings;
  /** `realDataApproved` is true only in AUTHORIZED_DESK with the flag, a processor agreement reference and confirmed data residency. */
  ai: { realDataApproved: boolean; perCase: number; perDay: number; kbVersion?: string; live?: { apiKey: string; agentIds: Partial<Record<AgentKey | UpgradeAgentKey, string>> } };
  /** B02 fixed desk fee (paise) and the secret that signs payment webhooks. */
  payments: { feePaise: string; webhookSecret: string };
  razorpayTest?: { keyId: string; keySecret: string };
  /** Which adapters are real. Everything is FAKE unless its gate passed at startup. */
  providers: { telephony: "FAKE" | "EXOTEL" | "PLIVO"; voice: "FAKE" | "SARVAM"; payments: "FAKE" | "RAZORPAY" };
  /** Hosted infrastructure (Cloud KMS, Cloud Tasks). Present only in AUTHORIZED_DESK, where fake keys are refused. */
  infra?: { logSigningKey: string; contactDekKey: string; tasksQueue: string; serviceUrl: string };
}
interface DeskApproval {
  projectId: string; orgId: string; packDiscriminator: string; reference: string; reviewedBy: string;
  validUntil: string; retainWorkingDays: number; retainAuditDays: number;
  localCustodyApproved: true; documentEgressBlocked: true; publicHelp: Help;
  /** Paperwork gates (spec 9.2). Each live adapter checks the fields it needs before it may start. */
  dltEntityId?: string; dltTemplatesReviewedBy?: string; cpaasContractRef?: string;
  processorAgreements?: { cloud?: string; cpaas?: string; voice?: string; ai?: string; payments?: string };
  aiDataResidencyConfirmed?: boolean; aiModelName?: string;
  tahsildarInstructionRef?: string; dlsaTieUpRef?: string; advocatePanelRef?: string;
  witnesses?: { name: string; url: string; publicKey: string }[];
  fdTelephonyApproved?: boolean; neutralPayerRef?: string; safetyProtocolVersion?: string; dpdpNoticeVersion?: string; grievanceNumber?: string; retentionScheduleVersion?: string;
}
const loopback = /^(127\.0\.0\.1|localhost|\[::1\])(?::[1-9]\d{0,4})?$/i;
const emulatorHost = /^127\.0\.0\.1:[1-9]\d{0,4}$/;
const id = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/;
const validCode = (value: unknown) => typeof value === "string" && id.test(value);
const split = (value?: string) => value?.split(",").map(item => item.trim()).filter(Boolean) ?? [];
function fail(message: string): never { throw new Error(message); }

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = env.LIRA_MODE ?? "EMULATOR";
  if (mode !== "EMULATOR" && mode !== "HOSTED_FIXTURE" && mode !== "FIELD_DISCOVERY" && mode !== "AUTHORIZED_DESK") fail("Invalid API runtime mode");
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
  let bolna: Config["bolna"];
  if (env.LIRA_BOLNA_API_KEY) {
    const allowed = (env.LIRA_BOLNA_ALLOWED_NUMBERS ?? "").split(",").filter(item => item.trim()).map(item => normalizeNumber("MOBILE", item));
    if (realData(mode) || (env.CI && env.CI !== "false") || !/^[A-Za-z0-9-]{8,64}$/.test(env.LIRA_BOLNA_AGENT_ID ?? "") || !allowed.length || allowed.some(item => !item)) {
      fail("Bolna requires a non-production mode, an agent ID and a list of verified Indian mobile numbers");
    }
    bolna = { apiKey: env.LIRA_BOLNA_API_KEY, agentId: env.LIRA_BOLNA_AGENT_ID!, allowed: allowed as string[] };
  }
  let twilio: Config["twilio"];
  // Calls need a public address for the keys to come back. Without one, Twilio is simply off; a half-typed setup must not stop the desk.
  if (env.LIRA_TWILIO_ACCOUNT_SID && !env.LIRA_PUBLIC_URL) console.warn("Twilio calls are off: set LIRA_PUBLIC_URL to the online address to turn them on.");
  if (env.LIRA_TWILIO_ACCOUNT_SID && env.LIRA_PUBLIC_URL) {
    const allowed = (env.LIRA_TWILIO_ALLOWED_NUMBERS ?? "").split(",").filter(item => item.trim()).map(item => normalizeNumber("MOBILE", item));
    const publicUrl = (env.LIRA_PUBLIC_URL ?? "").replace(/\/+$/, "");
    if (realData(mode) || (env.CI && env.CI !== "false") || !/^AC[0-9a-f]{32}$/i.test(env.LIRA_TWILIO_ACCOUNT_SID) || !env.LIRA_TWILIO_AUTH_TOKEN ||
      !/^\+[1-9]\d{7,14}$/.test(env.LIRA_TWILIO_FROM ?? "") || !/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(publicUrl) || !allowed.length || allowed.some(item => !item)) {
      fail("Twilio requires a non-production mode, an account SID, auth token, From number, https LIRA_PUBLIC_URL and a list of verified Indian mobile numbers");
    }
    let smsTemplates: NonNullable<Config["twilio"]>["smsTemplates"];
    if (env.LIRA_TWILIO_SMS_TEMPLATES_JSON) {
      try {
        const parsed = JSON.parse(env.LIRA_TWILIO_SMS_TEMPLATES_JSON) as Record<string, { contentSid?: string; variables?: Record<string, string> }>;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.keys(parsed).length > 50) fail("Invalid Twilio SMS template map");
        for (const [templateId, template] of Object.entries(parsed)) {
          if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(templateId) || !template || !/^HX[0-9a-f]{32}$/i.test(template.contentSid ?? "") ||
            (template.variables !== undefined && (typeof template.variables !== "object" || Array.isArray(template.variables) ||
              Object.entries(template.variables).some(([position, name]) => !/^[1-9][0-9]?$/.test(position) || typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name))))) {
            fail("Invalid Twilio SMS template map");
          }
        }
        if (env.LIRA_TWILIO_SMS_APPROVED !== "true") fail("Twilio SMS needs explicit enablement");
        smsTemplates = parsed as NonNullable<typeof smsTemplates>;
      } catch { fail("Invalid Twilio SMS template map"); }
    }
    twilio = { accountSid: env.LIRA_TWILIO_ACCOUNT_SID, authToken: env.LIRA_TWILIO_AUTH_TOKEN!, from: env.LIRA_TWILIO_FROM!, allowed: allowed as string[], publicUrl,
      ...(smsTemplates ? { smsTemplates } : {}), ...(env.LIRA_SARVAM_API_KEY ? { sarvamKey: env.LIRA_SARVAM_API_KEY } : {}) };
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
  if (realData(mode)) {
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
  // shortcut: the fee amount is a placeholder until the team fixes the B02 price; set LIRA_B02_FEE_PAISE.
  const feePaise = env.LIRA_B02_FEE_PAISE ?? "20000";
  if (!/^(0|[1-9][0-9]{0,9})$/.test(feePaise)) fail("Invalid desk fee");
  const paymentsSecret = env.LIRA_RAZORPAY_WEBHOOK_SECRET ?? (mode === "EMULATOR" ? "emulator-razorpay-webhook-secret-00000000" : randomBytes(32).toString("hex"));
  const testKey = env.LIRA_RAZORPAY_TEST_KEY_ID, testSecret = env.LIRA_RAZORPAY_TEST_KEY_SECRET;
  if (testKey || testSecret) {
    if (mode !== "HOSTED_FIXTURE" || (env.CI && env.CI !== "false") || !/^rzp_test_[A-Za-z0-9]+$/.test(testKey ?? "") ||
      !testSecret || testSecret.length < 8 || !env.LIRA_RAZORPAY_WEBHOOK_SECRET || env.LIRA_RAZORPAY_WEBHOOK_SECRET.length < 16)
      fail("Razorpay test mode requires hosted fictional data, a test key, secret and webhook secret");
  }
  if (paymentsSecret.length < 16) fail("Invalid payment webhook secret");
  const perCase = Number(env.LIRA_AI_MAX_CALLS_PER_CASE ?? "20"), perDay = Number(env.LIRA_AI_MAX_CALLS_PER_DAY ?? "200");
  if (![perCase, perDay].every(value => Number.isInteger(value) && value >= 0 && value <= 10_000)) fail("Invalid AI budget");
  const realDataApproved = flag("LIRA_AI_REAL_DATA_APPROVED");
  if (realDataApproved && (!realData(mode) || !validCode(desk?.processorAgreements?.ai) || desk?.aiDataResidencyConfirmed !== true || !validCode(desk?.aiModelName))) {
    fail("Authorized desk AI approval needs a processor agreement reference, confirmed data residency and a pinned model in the approval file");
  }
  // Live Lyzr agents on fictional data only: never in a mode that holds real applicants.
  let live: Config["ai"]["live"];
  if (flag("LIRA_AI_SYNTHETIC_LIVE")) {
    const agentIds: Partial<Record<AgentKey | UpgradeAgentKey, string>> = {};
    for (const key of ["objector", "staff_explainer", "script_checker", "doc_reader_assist", "referral_drafter", "doc_crosschecker", "gap_audit", "voice_triage", "bank_objector", "price_narrator", "resolution_guide", "case_planner", "missing_heir"] as const) {
      const value = env["LIRA_LYZR_AGENT_" + key.toUpperCase()];
      if (value) agentIds[key] = value;
    }
    if (realData(mode) || (env.CI && env.CI !== "false") || !env.LIRA_LYZR_API_KEY || !agentIds.objector || !agentIds.staff_explainer ||
      !Object.values(agentIds).every(value => /^[a-f0-9]{24}$/i.test(value))) fail("Lyzr requires a fictional-data mode, an API key and agent IDs for objector and staff_explainer");
    live = { apiKey: env.LIRA_LYZR_API_KEY!, agentIds };
  }
  const pick = <const Z extends readonly string[]>(key: string, allowed: Z): Z[number] => {
    const value = env[key] ?? allowed[0]!;
    if (!allowed.includes(value)) fail("Invalid provider setting: " + key);
    return value as Z[number];
  };
  const providers = { telephony: pick("LIRA_TELEPHONY_PROVIDER", ["FAKE", "EXOTEL", "PLIVO"] as const), voice: pick("LIRA_VOICE_PROVIDER", ["FAKE", "SARVAM"] as const),
    payments: pick("LIRA_PAYMENTS_PROVIDER", ["FAKE", "RAZORPAY"] as const) };
  // Spec 9.3: a live adapter starts only with its paperwork in the approval file and its secrets present. CI blocks all of them.
  const need = (ok: unknown, what: string) => { if (!ok) fail("Live provider gate not met: " + what); };
  const ref = (value: unknown) => validCode(value);
  const secretsPresent = (...keys: string[]) => keys.every(key => (env[key] ?? "").length >= 8);
  if (Object.values(providers).some(value => value !== "FAKE")) need(!(env.CI && env.CI !== "false"), "live providers are blocked in CI");
  if (providers.telephony !== "FAKE") {
    need(mode === "AUTHORIZED_DESK" || (mode === "FIELD_DISCOVERY" && desk?.fdTelephonyApproved === true), "telephony needs AUTHORIZED_DESK, or FIELD_DISCOVERY with fdTelephonyApproved");
    need(ref(desk?.dltEntityId) && ref(desk?.cpaasContractRef) && ref(desk?.processorAgreements?.cpaas) && ref(desk?.dpdpNoticeVersion) && desk?.grievanceNumber, "telephony needs dltEntityId, cpaasContractRef, processorAgreements.cpaas, dpdpNoticeVersion and grievanceNumber in the approval file");
    need(providers.telephony === "EXOTEL" ? secretsPresent("LIRA_EXOTEL_ACCOUNT_SID", "LIRA_EXOTEL_API_KEY", "LIRA_EXOTEL_API_TOKEN", "LIRA_EXOTEL_CALLER_ID", "LIRA_EXOTEL_FLOW_ID_FIRST_CONTACT")
      : secretsPresent("LIRA_PLIVO_AUTH_ID", "LIRA_PLIVO_AUTH_TOKEN"), "telephony secrets");
    need(secretsPresent("LIRA_WEBHOOK_PATH_TOKEN"), "a reviewed webhook secret");
  }
  if (providers.voice !== "FAKE") {
    need(mode !== "EMULATOR", "voice needs a hosted mode");
    need(mode === "HOSTED_FIXTURE" || ref(desk?.processorAgreements?.voice), "voice needs processorAgreements.voice");
    need(secretsPresent("LIRA_SARVAM_API_KEY"), "voice secret");
  }
  if (providers.payments !== "FAKE") {
    need(mode === "AUTHORIZED_DESK", "payments need AUTHORIZED_DESK");
    need(ref(desk?.processorAgreements?.payments) && ref(desk?.neutralPayerRef), "payments need processorAgreements.payments and neutralPayerRef (B01)");
    need(secretsPresent("LIRA_RAZORPAY_KEY_ID", "LIRA_RAZORPAY_KEY_SECRET", "LIRA_RAZORPAY_WEBHOOK_SECRET"), "payments secrets");
  }
  if (mode !== "EMULATOR" && env.LIRA_WITNESS_ENDPOINTS_JSON) {
    try { need((JSON.parse(env.LIRA_WITNESS_ENDPOINTS_JSON) as unknown[]).length >= 2, "at least two witnesses"); } catch { fail("Live provider gate not met: witness endpoints"); }
  }
  let infra: Config["infra"];
  if (realData(mode)) {
    const key = (name: string, kind: "cryptoKeys" | "cryptoKeyVersions" | "queues") => {
      const value = env[name] ?? "";
      need(new RegExp("^projects/" + projectId + "/locations/asia-south1/(.+/)?" + kind + "/[A-Za-z0-9_-]+").test(value), name + " must be an asia-south1 resource of this project");
      return value;
    };
    infra = { logSigningKey: key("LIRA_KMS_LOG_SIGNING_KEY", "cryptoKeyVersions"), contactDekKey: key("LIRA_KMS_CONTACT_DEK_KEY", "cryptoKeys"), tasksQueue: key("LIRA_TASKS_QUEUE", "queues"),
      serviceUrl: env.LIRA_SERVICE_URL ?? "" };
    need(/^https:\/\/[A-Za-z0-9.-]+/.test(infra.serviceUrl), "LIRA_SERVICE_URL must be https");
    need(secretsPresent("LIRA_SECRET_LOOKUP_PEPPER", "LIRA_CONTACT_DEK_WRAPPED"), "vault pepper and wrapped data key");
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
    mode, projectId, host, port, hosts, origins, desk, lyzr, ...(bolna ? { bolna } : {}), ...(twilio ? { twilio } : {}), ...(testKey && testSecret ? { razorpayTest: { keyId: testKey, keySecret: testSecret } } : {}), webhookToken, ai: { realDataApproved, perCase, perDay, kbVersion: env.LIRA_LYZR_KB_VERSION ?? "v2_2026_12", ...(live ? { live } : {}) }, payments: { feePaise, webhookSecret: paymentsSecret }, providers, ...(infra ? { infra } : {}),
    fastDemoCalls: mode === "HOSTED_FIXTURE" && env.LIRA_DEMO_FAST_CALLS === "true",
    ladder: { ...defaultLadder, pushWindow, maxSms, maxCalls, ...(mode === "HOSTED_FIXTURE" && env.LIRA_DEMO_FAST_CALLS === "true" ? { headsUpMinutes: 1, retryMinutes: 2 } : {}) },
    cursorSecret: env.LIRA_CURSOR_SECRET || randomBytes(32).toString("hex"),
    // Upgrade settings. OCR sends a record image outside, so it stays off wherever real applicants are held.
    ocr: env.LIRA_OCR_GEMINI_KEY && !realData(mode) ? { apiKey: env.LIRA_OCR_GEMINI_KEY, model: env.LIRA_OCR_MODEL ?? "gemini-2.5-flash-lite" } : undefined,
    neo4j: env.NEO4J_URI && env.NEO4J_PASSWORD && !realData(mode) && !(env.CI && env.CI !== "false") ? { uri: env.NEO4J_URI, user: env.NEO4J_USERNAME ?? "neo4j", password: env.NEO4J_PASSWORD, database: env.NEO4J_DATABASE ?? "neo4j" } : undefined,
    speakKey: realData(mode) || (env.CI && env.CI !== "false") ? undefined : env.LIRA_SARVAM_API_KEY,
    upi: /^[\w.-]{2,64}@[A-Za-z]{2,32}$/.test(env.LIRA_UPI_VPA ?? "") ? { vpa: env.LIRA_UPI_VPA!, payee: env.LIRA_UPI_PAYEE_NAME ?? "LiRA Land Desk" } : undefined,
    requireRetainer: false,
    superflow: /^https:\/\//.test(env.LIRA_SUPERFLOW_WEBHOOK_URL ?? "") && (env.LIRA_SUPERFLOW_SECRET ?? "").length >= 16 ? { url: env.LIRA_SUPERFLOW_WEBHOOK_URL!, secret: env.LIRA_SUPERFLOW_SECRET! } : undefined,
    callbackSecret: (env.LIRA_LYZR_CALLBACK_SECRET ?? "").length >= 16 ? env.LIRA_LYZR_CALLBACK_SECRET : undefined,
    cronSecret: (env.LIRA_CRON_SECRET ?? "").length >= 16 ? env.LIRA_CRON_SECRET : undefined,
    raw, reports: flag("ENABLE_REPORT_RELEASE", true), numeric: flag("ENABLE_VALUATION_NUMBERS", true),
    sandbox: flag("ENABLE_SANDBOX", !realData(mode)) && !realData(mode),
    gemini, geminiKey: gemini ? env.GEMINI_API_KEY : undefined, geminiModel: gemini ? env.GEMINI_MODEL : undefined,
  };
}
export const loopbackHost = (host: string) => loopback.test(host);
export const loopbackPeer = (ip: string) => ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";

