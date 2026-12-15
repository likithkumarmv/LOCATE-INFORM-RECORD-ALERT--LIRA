import { Readable } from "node:stream";
import { createHash, randomUUID } from "node:crypto";
import fastify, { LogController, type FastifyReply, type FastifyRequest, type HTTPMethods } from "fastify";
import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import { Type as T, type Static, type TSchema } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import * as s from "../../packages/contracts/schema.js";
import { hidden, LiRAError } from "../../packages/contracts/errors.js";
import { publicHelp } from "../../packages/domain/explain.js";
import { questionFor } from "../../packages/domain/policy.js";
import type { ContactKeys, SyntheticModel, TaskQueue, TelephonyPort } from "../../packages/domain/ports.js";
import { MemoryTaskQueue } from "./adapters/tasks.js";
import { CloudTasksQueue } from "./adapters/gcp.js";
import { FakeTelephony } from "./adapters/telephony/fake.js";
import { Outreach } from "./outreach.js";
import { LocalLogSigner } from "./adapters/signer.js";
import { Statements } from "./statements.js";
import { Files } from "./files.js";
import { Alerts } from "./alerts.js";
import { Ai } from "./ai.js";
import { AiGateway, LyzrAgentTransport } from "./ai/gateway.js";
import { FixtureAgentTransport, type AgentTransport } from "./ai/fixtures.js";
import { Scripts } from "./scripts.js";
import { Privacy } from "./privacy.js";
import { Payments } from "./payments.js";
import { Ledger } from "./ledger.js";
import { AgentWork } from "./agentWork.js";
import { Speak } from "./speak.js";
import { Guests } from "./guest.js";
import { Field, feedbackInput, fieldNote } from "./field.js";
import { FakePayments } from "./adapters/payments.js";
import type { LogSigner, PaymentsPort } from "../../packages/domain/ports.js";
import { TransLog } from "./translog.js";
import { LocalContactKeys } from "./adapters/keys.js";
import { Contacts } from "./contacts.js";
import { LocalExtractor, MAX_BYTES, sniff, type Extractor } from "../../packages/evidence/importer.js";
import { ChromiumPrinter, type Printer } from "../../packages/reporting/print.js";
import type { Store, TokenAuth } from "../../packages/firebase/store.js";
import { nextStep } from "../../packs/karnataka.js";
import { directoryEntry, directoryRelease, jurisdictionDirectory } from "../../packs/india-directory.js";
import { landLawGoals, landLawReferences } from "../../packs/india-land-law.js";
import { searchSouthIndiaCorpus } from "../../packs/south-india-corpus.js";
import { Cases } from "./cases.js";
import { Heirs } from "./heirs.js";
import * as h from "../../packages/contracts/heirSchema.js";
import { loopbackHost, loopbackPeer, realData, type Config } from "./config.js";
import { casePath, Core, etag, pathFor, type Scope, type WriteInput } from "./core.js";
import { borrowFirstStep } from "../../packages/domain/borrow.js";
import { sellChecks } from "../../packages/domain/sellChecks.js";
import { Effects } from "./effects.js";
import { Ops } from "./ops.js";
import { Workers } from "./workers.js";
import { Upgrades } from "./upgrades.js";
import { MyLand } from "./myland.js";
import { registerUpgradeRoutes } from "./upgradeRoutes.js";

const org = "/v1/orgs/:orgId";
const kase = org + "/cases/:caseId";
const statuses = [400, 401, 403, 404, 409, 410, 412, 413, 415, 422, 428, 429, 500, 503];
const apiError = { ...s.errorSchema, $id: "LiRAErrorResponse" };
const errorResponses = Object.fromEntries(statuses.map(status => [status, { $ref: apiError.$id + "#" }]));
const headerValue = (line: string | string[] | undefined) => typeof line === "string" ? line : undefined;
const idKey = /^[A-Za-z0-9][A-Za-z0-9_.-]{7,95}$/;
const matchKey = /^"v[1-9][0-9]{0,8}"$/;

interface Dependencies {
  config: Config; store: Store; auth: TokenAuth; agents?: AgentTransport; payments?: PaymentsPort; signer?: LogSigner; extractor?: Extractor; printer?: Printer; model?: SyntheticModel;
  keys?: ContactKeys; telephony?: TelephonyPort; tasks?: TaskQueue; clock?: () => string; ids?: () => string; log?: boolean; backupSecret?: string; rate?: number;
}
type Handler<B, Q> = (ctx: { body: B; query: Q; params: Record<string, string>; scope: Scope; request: FastifyRequest; reply: FastifyReply; write: WriteInput }) => Promise<unknown>;
interface RouteDefinition<B extends TSchema, Q extends TSchema> {
  method: HTTPMethods; path: string; summary: string; body?: B; query?: Q; response: TSchema;
  status?: number; public?: boolean; mutate?: boolean; match?: boolean; upload?: boolean; pdf?: boolean; large?: boolean;
}

export async function buildApp(deps: Dependencies) {
  const { config } = deps;
  const app = fastify({
    logger: deps.log ? { level: "info", base: { application: "lira", environment: config.mode },
      serializers: { req: () => ({}), res: () => ({}) } } : false,
    logController: new LogController({ disableRequestLogging: true }), genReqId: () => randomUUID(), bodyLimit: 128 * 1024, requestTimeout: 55_000,
    connectionTimeout: 60_000, trustProxy: false,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: true, useDefaults: false, allErrors: false } },
    routerOptions: { maxParamLength: 96 },
  });
  app.addSchema(apiError);
  await app.register(swagger, {
    transform: ({ schema, url }) => ({
      url,
      schema: url.endsWith("/sources/import") ? {
        ...schema, consumes: ["multipart/form-data"], body: s.obj({
          metadata: T.String({ description: "JSON encoding of sourceInput. Send kind, issuer, reference, issuedOn, dateText and version.", "x-json-schema": s.sourceInput } as object),
          file: T.String({ format: "binary" }),
        }),
      } : schema,
    }),
    openapi: {
    openapi: "3.1.0", info: { title: "LiRA Backend", version: "1.0.0", description: "Source-linked land-record preparation and independent sandbox acknowledgement." },
    components: { securitySchemes: { StaffToken: { type: "http", scheme: "bearer", bearerFormat: "Firebase ID token" } } },
  } });
  await app.register(multipart, { limits: { files: 1, fields: 1, parts: 3, fileSize: MAX_BYTES + 1, fieldSize: 2048, headerPairs: 32 } });
  const core = new Core(config, deps.store, deps.clock, deps.ids);
  const effects = new Effects(core, deps.printer ?? new ChromiumPrinter());
  const cases = new Cases(core, effects);
  const heirs = new Heirs(core);
  // shortcut: hosted modes still use the locally derived vault key until the Cloud KMS adapter lands (M10).
  const keys = deps.keys ?? new LocalContactKeys(config.cursorSecret);
  const contacts = new Contacts(core, keys);
  const telephony = deps.telephony ?? new FakeTelephony(config.webhookToken);
  // shortcut: local P-256 signer until the Cloud KMS adapter lands (M10).
  const translog = new TransLog(core, deps.signer ?? new LocalLogSigner(config.cursorSecret));
  const statements = new Statements(core, keys, translog, telephony);
  const outreachTasks = deps.tasks ?? new MemoryTaskQueue();
  const outreach = new Outreach(core, keys, telephony, outreachTasks, statements);
  // An outbox entry survives process failure. Every running instance resumes delivery on startup and periodically.
  if (outreachTasks instanceof CloudTasksQueue) {
    const flush = () => { void outreachTasks.flush(deps.store).catch(error => app.log.error(error, "Outreach task outbox delivery failed")); };
    flush();
    const timer = setInterval(flush, 10_000);
    timer.unref();
    app.addHook("onClose", async () => clearInterval(timer));
  }
  const alerts = new Alerts(core, outreach, translog, statements);
  const files = new Files(core, translog, statements, outreach, deps.printer ?? new ChromiumPrinter());
  const gateway = new AiGateway(core, deps.agents ?? (config.ai.live ? new LyzrAgentTransport(config.ai.live.apiKey) : new FixtureAgentTransport()), config.ai.live?.agentIds);
  const scripts = new Scripts(core, gateway);
  const privacy = new Privacy(core);
  const payments = new Payments(core, deps.payments ?? new FakePayments());
  const ledger = new Ledger(core);
  const ops = new Ops(core, outreach, deps.backupSecret);
  const workers = new Workers(core, cases, deps.extractor ?? new LocalExtractor(), deps.model);
  const upgrades = new Upgrades(core, files, outreach, statements, translog, keys, telephony);
  const ai = new Ai(core, gateway, files, upgrades);
  app.addHook("onClose", async () => { await workers.close(); });

  const actor = new WeakMap<FastifyRequest, string>();
  const uploadSlots = new Set<string>();
  app.addHook("onRequestAbort", async request => { uploadSlots.delete(request.id); });
  const quotas = new Map<string, { expires: number; used: number }>();
  const maxRequests = deps.rate ?? 240;
  let readinessProbe: Promise<void> | undefined;
  const limit = (key: string, maximum: number) => {
    const now = Date.now();
    if (quotas.size > 300) for (const [id, entry] of quotas) if (entry.expires <= now) quotas.delete(id);
    if (quotas.size > 10_000 && !quotas.has(key)) throw new LiRAError(429, "RATE_LIMIT");
    let slot = quotas.get(key);
    if (!slot || slot.expires <= now) {
      slot = { used: 0, expires: now + 60_000 };
      quotas.set(key, slot);
    }
    if (++slot.used > maximum) throw new LiRAError(429, "RATE_LIMIT");
  };

  // Razorpay signs the exact bytes it sends, so this one route keeps its raw body next to the parsed one.
  app.addHook("preParsing", async (request, _reply, payload) => {
    if (request.url !== "/v1/payments/razorpay/webhook") return payload;
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of payload) {
      const bytes = Buffer.from(chunk as Uint8Array);
      size += bytes.length;
      if (size > 128 * 1024) throw new LiRAError(413, "SOURCE_TOO_LARGE");
      chunks.push(bytes);
    }
    const raw = Buffer.concat(chunks);
    (request as unknown as { rawBody: Buffer }).rawBody = raw;
    return Readable.from(raw);
  });
  app.addHook("onRequest", async (request, reply) => {
    reply.header("x-request-id", request.id).header("cache-control", "no-store").header("x-content-type-options", "nosniff")
      .header("x-frame-options", "DENY").header("referrer-policy", "no-referrer")
      .header("content-security-policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (config.mode === "HOSTED_FIXTURE" || realData(config.mode)) reply.header("strict-transport-security", "max-age=31536000; includeSubDomains");
    const host = request.headers.host ?? "";
    const origin = request.headers.origin;
    if (config.mode === "HOSTED_FIXTURE" ? !config.hosts.includes(host) : !loopbackHost(host) ||
      (config.hosts.length > 0 && !config.hosts.includes(host)) || !loopbackPeer(request.ip)) throw new LiRAError(403, "INVALID_INGRESS");
    const multipartBody = request.headers["content-type"]?.toLowerCase().startsWith("multipart/") === true;
    if (multipartBody && (config.mode === "HOSTED_FIXTURE" || !config.raw)) throw new LiRAError(415, "RAW_UPLOAD_DISABLED");
    if (origin) {
      if (!config.origins.includes(origin)) throw new LiRAError(403, "ORIGIN_NOT_ALLOWED");
      reply.header("access-control-allow-origin", origin).header("vary", "Origin")
        .header("access-control-expose-headers", "ETag, X-Request-Id, X-Content-Sha256");
      if (request.method === "OPTIONS") {
        await reply.code(204).header("access-control-allow-methods", "GET, POST, PATCH, OPTIONS")
          .header("access-control-allow-headers", "authorization, content-type, idempotency-key, if-match").send();
      }
    }
  });
  app.options("/*", async (_request, reply) => reply.code(204).send());

  app.setNotFoundHandler(async () => { throw hidden(); });
  app.setErrorHandler((error, request, reply) => {
    const fault = error as { validation?: unknown; statusCode?: number; code?: string | number };
    const upstream = ["4", "8", "10", "13", "14", "16", "ECONNREFUSED", "ENETUNREACH", "ETIMEDOUT"].includes(String(fault.code));
    const typed = error instanceof LiRAError ? error
      : fault.validation ? new LiRAError(400, "INVALID_REQUEST")
      : upstream ? new LiRAError(503, "AUTHORITY_UNAVAILABLE")
      : fault.statusCode === 413 ? new LiRAError(413, "SOURCE_TOO_LARGE")
      : fault.statusCode === 415 ? new LiRAError(415, "UNSUPPORTED_MEDIA")
      : fault.statusCode && fault.statusCode < 500 ? new LiRAError(fault.statusCode, "INVALID_REQUEST")
      : new LiRAError(500, "INTERNAL_ERROR");
    if (typed.status >= 500) {
      const diagnostic = { requestId: request.id, route: request.routeOptions.url, code: typed.code,
        kind: error instanceof Error ? error.name : "unknown", detail: error instanceof Error ? error.message : "unknown" };
      // The hosted desk disables Fastify's request logger. Keep failures observable there without logging request bodies or credentials.
      if (deps.log) request.log.warn(diagnostic, "failure");
      else console.error("LiRA API failure", diagnostic);
    }
    if (typed.status === 429) reply.header("retry-after", "60");
    reply.code(typed.status).send({ error: { code: typed.code, messageKey: "error." + typed.code.toLowerCase(),
      retryable: typed.retryable }, requestId: request.id });
  });
  app.addHook("onResponse", (request, reply, done) => {
    uploadSlots.delete(request.id);
    const route = request.routeOptions.url;
    if (route && !route.includes("/public/")) request.log.info({
      requestId: request.id, route, method: request.method, status: reply.statusCode,
      latencyMs: Math.round(reply.elapsedTime),
    }, "http");
    done();
  });

  function route<B extends TSchema = typeof s.empty, Q extends TSchema = typeof s.empty>(definition: RouteDefinition<B, Q>, handler: Handler<Static<B>, Static<Q>>) {
    const keys = [...definition.path.matchAll(/:([A-Za-z]+)/g)].map(match => match[1]!);
    const paramSchema = s.obj(Object.fromEntries(keys.map(key => [key, key === "version" ? s.code : key === "hash" ? s.sha : s.id])));
    const headers = T.Object({
      ...(definition.mutate ? { "idempotency-key": T.String({ pattern: idKey.source }) } : {}),
      ...(definition.match ? { "if-match": T.String({ pattern: matchKey.source }) } : {}),
    }, { additionalProperties: true });
    const body = definition.body;
    const status = definition.status ?? 200;
    app.route({
      method: definition.method, url: definition.path,
      // Only the masked-image reader takes a body larger than the usual 128 KB.
      ...(definition.large ? { bodyLimit: 3 * 1024 * 1024 } : {}),
      schema: { summary: definition.summary, security: definition.public ? [] : [{ StaffToken: [] }],
        params: paramSchema, querystring: definition.query ?? s.empty, headers,
        ...(body ? { body } : {}),

        response: { ...errorResponses, [status]: definition.pdf
          ? { description: "A4 advisory PDF", content: { "application/pdf": { schema: definition.response } } } : definition.response },
      },
      onRequest: async request => {
        const params = request.params as Record<string, string>;
        if (definition.public) {
          if (!definition.path.includes("/public/")) limit("public:" + request.ip, maxRequests);
          return;
        }
        const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
        if (definition.upload && !config.raw) throw new LiRAError(415, "RAW_UPLOAD_DISABLED");
        limit("peer:" + request.ip, maxRequests * 4);
        const authHeader = request.headers.authorization;
        if (!authHeader || !/^Bearer [A-Za-z0-9_.-]{30,4096}$/.test(authHeader)) throw new LiRAError(401, "UNAUTHENTICATED");
        const uid = await deps.auth.verify(authHeader.slice(7));
        actor.set(request, uid);
        limit("staff:" + uid, maxRequests);
        if (definition.mutate && !idKey.test(headerValue(request.headers["idempotency-key"]) ?? "")) throw new LiRAError(400, "IDEMPOTENCY_KEY_REQUIRED");
        if (definition.match) {
          const value = headerValue(request.headers["if-match"]);
          if (!value) throw new LiRAError(428, "PRECONDITION_REQUIRED");
          if (!matchKey.test(value)) throw new LiRAError(400, "INVALID_PRECONDITION");
        }
        if (definition.upload) {
          if (!Value.Check(paramSchema, params)) throw new LiRAError(400, "INVALID_REQUEST");
          if (contentType !== "multipart/form-data") throw new LiRAError(415, "UNSUPPORTED_MEDIA");
          const length = Number(request.headers["content-length"] ?? 0);
          if (length > MAX_BYTES + 8192) throw new LiRAError(413, "SOURCE_TOO_LARGE");
          await cases.checkUpload({ org: params.orgId!, id: params.caseId!, uid });
          if (uploadSlots.size >= 2) throw new LiRAError(429, "DESK_BUSY");
          uploadSlots.add(request.id);
        } else if (["PATCH", "POST"].includes(request.method) && contentType !== "application/json") throw new LiRAError(415, "UNSUPPORTED_MEDIA");
      },
      preValidation: async request => {
        if (body && !Value.Check(body, request.body)) throw new LiRAError(400, "INVALID_REQUEST");
      },
      handler: async (request, reply) => {
        const params = request.params as Record<string, string>;
        const query = request.query as Static<Q>;
        const body = request.body as Static<B>;
        const scope = { org: params.orgId!, id: params.caseId!, uid: actor.get(request)! };
        const write = { route: definition.path.replace(/:([A-Za-z]+)/g, (_, name) => params[name]!), key: headerValue(request.headers["idempotency-key"]) ?? "",
          payload: body, ifMatch: headerValue(request.headers["if-match"]) };
        const outcome = await handler({ body, query, params, scope, request, reply, write });
        const version = (outcome as { version?: number } | null)?.version;
        if (version && !definition.public) reply.header("etag", etag(version));
        if (definition.pdf) reply.header("content-type", "application/pdf").header("content-disposition", 'inline; filename="lira-advisory.pdf"')
          .header("x-content-sha256", createHash("sha256").update(outcome as Buffer).digest("hex"));
        return reply.code(status).send(outcome);
      },
    });
  }

  const health = s.obj({ status: s.enumeration(["UP", "READY"]), version: T.Literal("1.0.0") });
  route({ method: "GET", path: "/v1/health/live", public: true, summary: "Liveness", response: health }, async () => ({ status: "UP", version: "1.0.0" }));
  route({ method: "GET", path: "/v1/health/ready", public: true, summary: "Authority readiness", response: health }, async () => {
    readinessProbe ??= deps.store.ready().finally(() => { readinessProbe = undefined; });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([readinessProbe, new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Authority deadline")), 2000);
      })]);
    } catch { throw new LiRAError(503, "AUTHORITY_UNAVAILABLE"); }
    finally { clearTimeout(timer); }
    return { status: "READY", version: "1.0.0" };
  });
  const getPublic = async (locality: string | undefined, locale: "en" | "kn", goal?: "inherit" | "sell" | "borrow") => {
    const localities = config.desk ? [config.desk.publicHelp.locality] : ["ka", "ka-demo", "ka-closed"];
    if (!localities.includes(locality ?? "")) throw hidden();
    const help = publicHelp(core.help(), locale, core.clock());
    return goal ? { help, goal, questionCode: questionFor[goal], lineText: nextStep[questionFor[goal]][locale], checkedOn: help.checkedOn } : help;
  };
  route({ method: "GET", path: "/v1/public/help/:locality", public: true, summary: "Generic independent walk-in and alternate",
    query: s.obj({ locale: s.optional(s.locale) }), response: s.helpView }, async ({ query, params }) => getPublic(params.locality, query.locale ?? "en"));
  route({ method: "GET", path: "/v1/public/guidance/:locality", public: true, summary: "Dated general guidance",
    query: s.obj({ locale: s.optional(s.locale), goal: s.goal }), response: s.obj({ help: s.helpView, goal: s.goal, questionCode: s.question,
      lineText: s.str(500), checkedOn: s.date }) }, async ({ query, params }) => getPublic(params.locality, query.locale ?? "en", query.goal));
  const showSyntheticDeskDemo = !realData(config.mode);
  route({ method: "GET", path: "/v1/public/land-law/:jurisdiction", public: true, summary: "Read selected published land-law references",
    query: s.obj({ goal: s.enumeration(landLawGoals), q: s.optional(s.str(90)) }), response: s.landLawResponse }, async ({ params, query }) => {
    const jurisdiction = params.jurisdiction!.toUpperCase();
    if (jurisdiction !== "IN" && !directoryEntry(jurisdiction, showSyntheticDeskDemo)) throw hidden();
    return {
      ...landLawReferences(jurisdiction, query.goal, query.q),
      corpus: await searchSouthIndiaCorpus(jurisdiction, query.q ?? ""),
    };
  });
  route({ method: "GET", path: "/v1/public/jurisdictions", public: true, summary: "List Indian states and union territories and LiRA service coverage",
    response: s.publicJurisdictions }, async () => ({
    ...directoryRelease, jurisdictions: jurisdictionDirectory(showSyntheticDeskDemo),
  }));
  route({ method: "GET", path: "/v1/public/jurisdictions/:jurisdiction", public: true, summary: "Find published government and legal-aid sources",
    response: s.publicJurisdictionDetail }, async ({ params }) => {
    const jurisdiction = directoryEntry(params.jurisdiction!.toUpperCase(), showSyntheticDeskDemo);
    if (!jurisdiction) throw hidden();
    return { ...directoryRelease, jurisdiction };
  });
  route({ method: "GET", path: org + "/me", summary: "Current seat", response: s.obj({ uid: s.id, role: s.role, capabilities: s.list(s.code) }) },
    async ({ scope }) => ops.me(scope));
  route({ method: "GET", path: org + "/cases", summary: "Assigned cases", query: s.emptyPage, response: s.paged(s.caseSummary) },
    async ({ scope, query }) => cases.list(scope, query));
  route({ method: "POST", path: org + "/cases", summary: "Create case", body: s.caseInput, response: s.mutation, mutate: true, status: 201 },
    async ({ scope, write, body }) => cases.create(scope, write, body));
  route({ method: "GET", path: kase, summary: "Read assigned case", response: s.caseRead }, async ({ scope }) => cases.get(scope));
  route({ method: "PATCH", path: kase, summary: "Update material case scope", body: s.casePatch, response: s.mutation, mutate: true, match: true },
    async ({ scope, write, body }) => cases.patch(scope, write, body));
  for (const action of ["close", "withdraw"] as const) route({ method: "POST", path: kase + "/" + action, summary: "Record case " + action,
    body: s.obj({ reason: s.enumeration(["OPERATOR_REQUEST", "RESIDENT_REQUEST", "HOST_POLICY"]), authorized: T.Literal(true) }),
    response: s.mutation, mutate: true, match: true },
  async ({ scope, write }) => cases.transition(scope, write, action === "close" ? "CLOSED" : "WITHDRAWN"));
  route({ method: "POST", path: kase + "/assign", summary: "Assign verified staff", body: s.obj({ staff: T.Array(s.id, { maxItems: 12, uniqueItems: true }) }),
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body }) => cases.assign(scope, write, body.staff));
  route({ method: "POST", path: kase + "/sources/fixture", summary: "Attach server-owned synthetic evidence", body: s.obj({ fixtureId: s.id }),
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => cases.addFixture(scope, write, body.fixtureId));
  route({ method: "POST", path: kase + "/sources/manual", summary: "Attach manually attested metadata", body: s.manualSource,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => cases.addManual(scope, write, body));
  route({ method: "POST", path: kase + "/sources/import", summary: "Desk-only transient PDF or photo import", upload: true,
    response: s.mutation, mutate: true, match: true, status: 202 }, async ({ scope, write, request }) => {
    let metadata: unknown;
    let contentType: string | undefined;
    const buffers: Buffer[] = [];
    let length = 0;
    for await (const part of request.parts()) {
      if (part.type === "field" && part.fieldname === "metadata" && typeof part.value === "string" && !part.valueTruncated) {
        try { metadata = JSON.parse(part.value); } catch { throw new LiRAError(400, "INVALID_SOURCE_METADATA"); }
      } else if (part.type === "file" && part.fieldname === "file") {
        contentType = part.mimetype.toLowerCase();
        for await (const piece of part.file) {
          const chunk = piece as Buffer;
          length += chunk.length;
          if (length > MAX_BYTES) throw new LiRAError(413, "SOURCE_TOO_LARGE");
          buffers.push(chunk);
        }
        if (part.file.truncated) throw new LiRAError(413, "SOURCE_TOO_LARGE");
      } else throw new LiRAError(400, "INVALID_SOURCE_PART");
    }
    if (!contentType || !length || !Value.Check(s.sourceInput, metadata)) throw new LiRAError(400, "INVALID_SOURCE_METADATA");
    const bytes = Buffer.concat(buffers, length);
    const format = sniff(bytes, contentType);
    return workers.upload(scope, write, metadata, bytes, format, createHash("sha256").update(bytes).digest("hex"));
  });
  route({ method: "GET", path: kase + "/sources", summary: "List scoped evidence and reviewed field references",
    query: s.obj({ revision: s.optional(s.positive) }), response: s.sourceInventory },
  async ({ scope, query }) => cases.sources(scope, query.revision));
  route({ method: "GET", path: kase + "/sources/:sourceId", summary: "Read scoped evidence metadata", response: s.sourceRead },
    async ({ scope, params }) => cases.source(scope, params.sourceId!));
  route({ method: "POST", path: kase + "/facts/review", summary: "Review exact evidence fields", body: s.factReview, response: s.mutation, mutate: true, match: true },
    async ({ scope, write, body }) => cases.review(scope, write, body.entries));
  for (const [name, response] of [["findings", s.findingRead], ["checklist", s.checklistRead], ["explanation", s.explanationView]] as const) {
    route({ method: "GET", path: kase + "/" + name, summary: "Read case " + name, query: s.reviewPage, response },
      async ({ scope, query }) => cases.projection(scope, name, query));
  }
  route({ method: "POST", path: kase + "/recompute", summary: "Recompute deterministic projection", body: s.empty, match: true,
    response: s.obj({ revision: s.positive, checklist: s.checklistView, findings: s.list(s.finding) }) },
  async ({ scope, write }) => cases.recompute(scope, write.ifMatch));
  route({ method: "POST", path: kase + "/comparables", summary: "Stage a comparable sale", body: s.comparableInput, response: s.mutation, mutate: true, match: true, status: 201 },
    async ({ scope, write, body }) => cases.comparable(scope, write, body));
  route({ method: "POST", path: kase + "/comparables/:id/review", summary: "Review a proposed comparable", body: s.obj({ include: T.Boolean(), reason: s.code }),
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => cases.comparableReview(scope, write, params.id!, body));
  route({ method: "POST", path: kase + "/price-range/evaluate", summary: "Indicative registered-price range, or abstain",
    body: s.obj({ comparableIds: s.optional(T.Array(s.id, { maxItems: 40, uniqueItems: true })), guidanceValuePaise: s.optional(T.String({ pattern: "^[1-9][0-9]{0,15}$" })) }),
    response: s.mutation, mutate: true, match: true, status: 201 },
  async ({ scope, write, body }) => cases.valuation(scope, write, body.comparableIds, body.guidanceValuePaise));
  route({ method: "GET", path: kase + "/price-ranges/:id", summary: "Read an indicative registered-price range", response: s.valuation },
    async ({ scope, params }) => cases.valuations(scope, params.id!));
  // Renamed in v2 (spec 6.5); the old paths answer 410 for one release.
  for (const [method, path] of [["POST", "/valuation/evaluate"], ["GET", "/valuations/:id"]] as const) {
    app.route({ method, url: kase + path, schema: { hide: true }, handler: async () => { throw new LiRAError(410, "GONE"); } });
  }
  route({ method: "POST", path: kase + "/agent-runs", summary: "Start bounded advisory planning", body: s.obj({ fixtureId: s.optional(s.id) }),
    response: s.mutation, mutate: true, match: true, status: 202 }, async ({ scope, write, body }) => workers.agent(scope, write, body.fixtureId));
  route({ method: "GET", path: kase + "/agent-runs/:id", summary: "Read bounded advisory trace", response: s.agentRun },
    async ({ scope, params }) => workers.run(scope, params.id!));
  route({ method: "GET", path: kase + "/records", summary: "List case proposal decisions and recorded outcomes", query: s.emptyPage, response: s.caseRecords },
    async ({ scope, query }) => effects.records(scope, query));
  route({ method: "POST", path: kase + "/proposals", summary: "Pin a consequential proposal", body: s.proposalInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => effects.propose(scope, write, body));
  route({ method: "GET", path: kase + "/proposals/:id", summary: "Inspect exact proposal", response: s.proposalView },
    async ({ scope, params }) => effects.proposal(scope, params.id!));
  route({ method: "POST", path: kase + "/proposals/:id/decision", summary: "Independently decide exact proposal", body: s.decisionInput,
    response: s.mutation, mutate: true }, async ({ scope, write, body, params }) => effects.decision(scope, write, params.id!, body));
  route({ method: "POST", path: kase + "/approved-actions/:approvalId/enqueue", summary: "Enqueue one sandbox task per approval", body: s.empty,
    response: s.mutation, mutate: true, status: 202 }, async ({ scope, write, params }) => effects.enqueue(scope, write, params.approvalId!));
  route({ method: "GET", path: kase + "/actions/:actionId", summary: "Reconcile sandbox state", response: s.sandboxAction },
    async ({ scope, params }) => effects.action(scope, params.actionId!));
  route({ method: "GET", path: org + "/sandbox/inbox", summary: "Pull minimized sandbox tasks", query: s.emptyPage, response: s.paged(s.sandboxTask) },
    async ({ scope, query }) => effects.inbox(scope, query));
  route({ method: "POST", path: org + "/sandbox/inbox/:actionId/ack", summary: "Commit independent deterministic sandbox receipt",
    body: s.obj({ receiptKey: s.code }), response: s.mutation, mutate: true }, async ({ scope, write, body, params }) => effects.ack(scope, write, params.actionId!, body.receiptKey));
  route({ method: "POST", path: kase + "/packets", summary: "Issue approved advisory snapshot", body: s.obj({ approvalId: s.id }),
    response: s.mutation, mutate: true, status: 201 }, async ({ scope, write, body }) => effects.issue(scope, write, body.approvalId));
  for (const suffix of ["", "/peek"]) route({ method: "GET", path: kase + "/packets/:packetId" + suffix, summary: "View authorized advisory packet", response: s.packet },
    async ({ scope, params }) => effects.packet(scope, params.packetId!));
  route({ method: "GET", path: kase + "/packets/:packetId/pdf", summary: "Render authorized offline A4 PDF", pdf: true, response: T.String({ format: "binary" }) },
    async ({ scope, params }) => effects.pdf(scope, params.packetId!));
  route({ method: "POST", path: kase + "/events/official", summary: "Stage a supplied official source event", body: s.officialInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => cases.official(scope, write, body));
  route({ method: "POST", path: kase + "/events/:id/verify", summary: "Independently verify supplied official event", body: s.obj({ confirmed: T.Boolean() }),
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => cases.verify(scope, write, params.id!, body.confirmed));
  route({ method: "POST", path: kase + "/reminders", summary: "Schedule internal reminder", body: s.reminderInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => cases.reminder(scope, write, body));
  for (const name of ["timeline", "alerts"]) route({ method: "GET", path: kase + "/" + name, summary: "Read case " + name, query: s.emptyPage, response: s.timeline },
    async ({ scope, query }) => cases.history(scope, query, name === "alerts"));
  route({ method: "GET", path: org + "/jobs/:jobId", summary: "Read source job state", response: s.job },
    async ({ scope, params }) => workers.job(scope.org, scope.uid, params.jobId!));
  route({ method: "GET", path: org + "/packs", summary: "List current policy versions", query: s.emptyPage,
    response: s.paged(s.obj({ id: s.id, version: s.code })) }, async ({ scope, query }) => ops.packs(scope, query));
  route({ method: "POST", path: org + "/packs", summary: "Stage a typed pack", body: s.lattice, response: s.mutation, mutate: true, status: 201 },
    async ({ scope, write, body }) => ops.stagePack(scope, write, body));
  route({ method: "GET", path: org + "/packs/:packId/versions/:version", summary: "Inspect staged policy",
    response: s.obj({ draft: s.obj({ ...s.lattice.properties, publisher: s.id, checkedOn: s.date, state: T.Literal("STAGED"), synthetic: T.Boolean() }), digest: s.sha }) },
  async ({ scope, params }) => ops.packDraft(scope, params.packId!, params.version!));
  route({ method: "POST", path: org + "/packs/:packId/versions/:version/publish", summary: "Independently publish policy version", body: s.obj({ digest: s.sha }),
    response: s.mutation, mutate: true }, async ({ scope, write, body, params }) => ops.publish(scope, write, params.packId!, params.version!, body.digest));
  route({ method: "PATCH", path: org + "/members/:uid", summary: "Update or revoke staff membership", body: s.obj({ active: T.Boolean(), role: s.optional(s.role) }),
    response: s.mutation, mutate: true }, async ({ scope, write, body, params }) => ops.updateMember(scope, write, params.uid!, body));
  // v2 M1: family graph and the over-inclusive contact list (never shares).
  route({ method: "POST", path: kase + "/family/intake", summary: "Record the reported family graph as display tokens", body: h.familyIntake,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => heirs.intake(scope, write, body));
  route({ method: "POST", path: kase + "/family/add", summary: "Add a person left out of the family list", body: h.addPersonInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => heirs.addPerson(scope, write, body));
  route({ method: "POST", path: kase + "/family/answers", summary: "Record answers to open succession questions", body: h.familyAnswers,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body }) => heirs.answers(scope, write, body));
  route({ method: "POST", path: kase + "/rules/run", summary: "Recompute who must be contacted, open questions and routing", body: s.empty,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write }) => heirs.run(scope, write));
  route({ method: "GET", path: kase + "/rules", summary: "Read the last contact list, open questions, routing and flags", response: h.rulesResult },
    async ({ scope }) => heirs.rules(scope));
  route({ method: "GET", path: kase + "/persons", summary: "List people who may be heirs", response: h.personList }, async ({ scope }) => heirs.list(scope));
  route({ method: "GET", path: kase + "/persons/:personId", summary: "Read one person", response: h.personView },
    async ({ scope, params }) => heirs.person(scope, params.personId!));
  route({ method: "POST", path: kase + "/persons/:personId/sibling-list", summary: "Record a heir's unprimed sibling list", body: h.siblingListInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => heirs.siblingList(scope, write, params.personId!, body.labels));
  route({ method: "POST", path: kase + "/persons/:personId/death-claim", summary: "Record a death claim without removing the person", body: h.deathClaimInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => heirs.deathClaim(scope, write, params.personId!, body));
  // v2 M2: contact vault, provenance, opt-out and protected mode.
  route({ method: "POST", path: kase + "/persons/:personId/contacts", summary: "Add a contact point with its provenance", body: h.contactInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body, params }) => contacts.add(scope, write, params.personId!, body));
  route({ method: "GET", path: kase + "/persons/:personId/contacts", summary: "List masked contact points", response: h.contactList },
    async ({ scope, params }) => contacts.list(scope, params.personId!));
  route({ method: "POST", path: kase + "/persons/:personId/protect", summary: "Turn on protected mode", body: s.empty,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, params }) => contacts.protect(scope, write, params.personId!));
  route({ method: "POST", path: kase + "/persons/:personId/opt-out", summary: "Record an opt-out and block the heir's numbers", body: s.empty,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, params }) => contacts.optOut(scope, write, params.personId!));
  // v2 M3: outreach ladder, in-person visits, provider webhooks (public, token-verified) and internal task delivery.
  route({ method: "POST", path: kase + "/outreach/start", summary: "Start the outreach ladder for everyone on the contact list", body: s.empty,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write }) => { await upgrades.assertOutreachAllowed(scope); return outreach.start(scope, write); });
  route({ method: "GET", path: kase + "/outreach", summary: "Ladder state per person, without numbers", response: h.outreachView },
    async ({ scope }) => outreach.view(scope));
  route({ method: "POST", path: kase + "/attempts/:attemptId/reconcile", summary: "Reviewer records a provider-confirmed outcome for an uncertain call", body: h.reconcileCallInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => outreach.reconcileCall(scope, write, params.attemptId!, body.outcome));
  route({ method: "POST", path: kase + "/attempts/:attemptId/reconcile-sms", summary: "Reviewer records a provider-confirmed outcome for an uncertain SMS", body: h.reconcileSmsInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => outreach.reconcileSms(scope, write, params.attemptId!, body.outcome));
  route({ method: "POST", path: kase + "/attempts/:attemptId/visit", summary: "Record an in-person visit", body: h.visitInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => outreach.visit(scope, write, params.attemptId!, body));
  route({ method: "POST", path: "/v1/telephony/:provider/gather", public: true, summary: "Provider DTMF step", body: h.gatherInput, response: h.gatherReply },
    async ({ request, body }) => outreach.gather(request.headers, body));
  route({ method: "POST", path: "/v1/telephony/:provider/status", public: true, summary: "Provider call status", body: h.statusInput, response: h.ok },
    async ({ request, body }) => outreach.status(request.headers, body));
  route({ method: "POST", path: "/v1/telephony/:provider/inbound", public: true, summary: "Missed call or opt-out", body: h.inboundInput, response: h.ok },
    async ({ request, body }) => outreach.inbound(request.headers, body));
  route({ method: "POST", path: "/v1/sms/:provider/status", public: true, summary: "SMS delivery report", body: h.smsStatusInput, response: h.ok },
    async ({ request, body }) => outreach.smsStatus(request.headers, body));
  route({ method: "POST", path: "/v1/internal/tasks", public: true, summary: "Deliver a queued outreach task", body: h.taskInput, response: h.ok },
    async ({ request, body }) => { await outreach.runTask(request.headers, body); return { ok: true }; });
  // v2 M4: statements, read-back and the transparency log.
  route({ method: "POST", path: kase + "/statements/in-person", summary: "Record an in-person readback statement", body: h.inPersonInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => statements.inPerson(scope, write, body));
  route({ method: "POST", path: kase + "/persons/:personId/withdraw-objection", summary: "Central reviewer records that an objection was withdrawn or decided",
    body: s.obj({ reference: T.String({ minLength: 6, maxLength: 200 }) }), response: s.mutation, mutate: true, match: true },
  async ({ scope, write, params, body }) => statements.withdrawObjection(scope, write, params.personId!, body.reference));
  route({ method: "POST", path: kase + "/statements/:statementId/confirm-visit", summary: "A second staff member confirms an in-person statement", body: s.empty,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, params }) => statements.confirmVisit(scope, write, params.statementId!));
  route({ method: "POST", path: kase + "/statements/:statementId/spoken-review", summary: "Human review of spoken answers", body: h.spokenReviewInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => statements.spokenReview(scope, write, params.statementId!, body));
  route({ method: "GET", path: kase + "/persons/:personId/statements", summary: "List statement versions", response: h.statementList },
    async ({ scope, params }) => statements.list(scope, params.personId!));
  route({ method: "POST", path: "/v1/telephony/:provider/readback", public: true, summary: "Heir read-back by receipt code", body: h.readbackInput, response: h.readbackReply },
    async ({ request, body }) => { if (!telephony.verifyWebhook(request.headers)) throw new LiRAError(401, "WEBHOOK_UNVERIFIED"); return statements.readback(body); });
  route({ method: "POST", path: org + "/log/heads", summary: "Sign the current tree head", body: s.empty, response: s.mutation, mutate: true },
    async ({ scope, write }) => translog.signHead(scope, write));
  route({ method: "GET", path: org + "/log/heads/latest", summary: "Latest signed tree head", response: h.treeHead }, async ({ scope }) => translog.latest(scope.org));
  route({ method: "GET", path: org + "/log/proof/:leaf", summary: "Inclusion proof", query: s.obj({ size: T.Integer({ minimum: 1 }) }), response: h.inclusion },
    async ({ scope, params, query }) => translog.proof(scope.org, Number(params.leaf), query.size));
  route({ method: "POST", path: org + "/log/witness", summary: "Witness reports an observed head", body: h.witnessInput, response: s.mutation, mutate: true },
    async ({ scope, write, body }) => translog.witness(scope, write, body));
  // v2 M5: readiness gate, two-person decisions, freeze, referrals, submit to VA, evidence pack.
  route({ method: "GET", path: kase + "/approvals", summary: "Two-person decisions: who proposed what, and whether it was applied", response: h.approvalList },
    async ({ scope }) => files.approvals(scope));
  route({ method: "GET", path: kase + "/readiness", summary: "COMPLETE or INCOMPLETE, with reasons", response: h.readinessView },
    async ({ scope }) => files.readiness(scope));
  route({ method: "POST", path: kase + "/persons/:personId/not-reached", summary: "Propose or confirm (second person) that a heir was not reached",
    body: s.empty, response: s.mutation, mutate: true, match: true }, async ({ scope, write, params }) => files.notReached(scope, write, params.personId!));
  route({ method: "POST", path: kase + "/persons/:personId/identity", summary: "Propose or confirm (second person) an identity tier",
    body: h.identityInput, response: s.mutation, mutate: true, match: true }, async ({ scope, write, params, body }) => files.acceptIdentity(scope, write, params.personId!, body.tier));
  route({ method: "POST", path: kase + "/flags/:flagId/close", summary: "Propose or confirm (second person) closing a flag",
    body: h.closeFlagInput, response: s.mutation, mutate: true, match: true }, async ({ scope, write, params, body }) => files.closeFlag(scope, write, params.flagId!, body.reason));
  route({ method: "POST", path: kase + "/submit-to-va", summary: "Operator proposes, a reviewer confirms; every heir is told at once",
    body: s.empty, response: s.mutation, mutate: true, match: true }, async ({ scope, write }) => {
    const receipt = await files.submitToVa(scope, write);
    if (receipt.status === "SUBMIT_TO_VA_PROPOSED") await upgrades.superflowTrigger(scope);
    if (receipt.status === "SUBMIT_TO_VA_APPLIED") {
      const proposed = (await files.approvals(scope)).items.find(item => item.kind === "SUBMIT_TO_VA");
      if (proposed) await upgrades.creditStipend(scope.org, scope.id, proposed.proposedBy);
    }
    return receipt;
  });
  route({ method: "POST", path: kase + "/freeze", summary: "Stop the file (reviewer, DLSA or safety lead)", body: h.freezeInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body }) => files.freeze(scope, write, body.reasonCode));
  route({ method: "POST", path: kase + "/unfreeze", summary: "Lift a freeze", body: s.empty, response: s.mutation, mutate: true, match: true },
    async ({ scope, write }) => files.unfreeze(scope, write));
  route({ method: "POST", path: kase + "/referrals", summary: "Offer a referral with the heir's consent", body: h.referralInput,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => files.referral(scope, write, body));
  route({ method: "GET", path: kase + "/evidence-pack", summary: "Statements with inclusion proofs for an inquiry", response: h.evidencePack },
    async ({ scope }) => files.evidencePack(scope));
  route({ method: "GET", path: kase + "/va-packet/pdf", summary: "VA packet PDF: COMPLETE or INCOMPLETE", pdf: true, response: T.String({ format: "binary" }) },
    async ({ scope }) => files.vaPacket(scope));
  // v2 M11: DPDP rights, grievances and aggregate metrics (R13, S13).
  route({ method: "POST", path: org + "/dsr", summary: "Open a data-rights request; erasure and access complete at once", body: h.dsrInput, response: s.mutation, mutate: true, status: 201 },
    async ({ scope, write, body }) => privacy.open(scope, write, body));
  route({ method: "POST", path: org + "/dsr/:requestId/close", summary: "Close a correction request with a resolution code", body: h.dsrClose, response: s.mutation, mutate: true },
    async ({ scope, write, body, params }) => privacy.close(scope, write, params.requestId!, body.resolution));
  route({ method: "GET", path: org + "/dsr/:requestId", summary: "Data-rights request and what is held (no numbers)", response: h.dsrView },
    async ({ scope, params }) => privacy.view(scope, params.requestId!));
  const field = new Field(core);
  const speak = new Speak(config.speakKey);
  route({ method: "GET", path: "/v1/public/speak/:lang/:name", public: true, summary: "A fixed screen sentence, spoken", response: T.String({ format: "binary" }) },
    async ({ params, reply }) => { const clip = await speak.audio(params.lang!, params.name!); reply.header("content-type", "audio/wav"); return clip; });
  route({ method: "POST", path: "/v1/public/feedback", public: true, summary: "Whether a reader understood a page; no personal data", body: feedbackInput, response: T.Any() },
    async ({ body }) => field.feedback(body));
  route({ method: "POST", path: org + "/field-notes", summary: "Record what was learnt on a village visit", body: fieldNote, response: s.mutation, mutate: true, status: 201 },
    async ({ scope, write, body }) => field.add(scope, write, body));
  route({ method: "GET", path: org + "/field-notes", summary: "Field answers added up, with no names", response: T.Any() }, async ({ scope }) => field.summary(scope));
  route({ method: "POST", path: org + "/grievances", summary: "Grievance intake from the line or the desk", body: h.grievanceInput, response: s.mutation, mutate: true, status: 201 },
    async ({ scope, write, body }) => privacy.grievance(scope, write, body));
  route({ method: "GET", path: org + "/ops/metrics", summary: "Reach and complaint rates with no personal data", response: h.metricsView },
    async ({ scope }) => privacy.metrics(scope));
  route({ method: "GET", path: org + "/ops/anomalies", summary: "One number on many files, or an operator with a high not-reached rate", response: h.anomalyView },
    async ({ scope }) => privacy.anomalies(scope));
  // v2 M10: Cloud Scheduler job (daily 23:55 IST) that signs the tree head; authenticated by the same secret as the task queue.
  route({ method: "POST", path: "/v1/internal/jobs/tree-head", public: true, summary: "Scheduler: sign the current tree head", body: h.jobInput, response: h.jobResult },
    async ({ request, body }) => { if (!telephony.verifyWebhook(request.headers)) throw new LiRAError(401, "WEBHOOK_UNVERIFIED"); return translog.signHeadJob(body.org); });
  route({ method: "POST", path: "/v1/internal/jobs/institutional-billing", public: true, summary: "Generate branch invoices for the current month", body: h.jobInput, response: h.jobResult },
    async ({ request, body }) => { if (!telephony.verifyWebhook(request.headers)) throw new LiRAError(401, "WEBHOOK_UNVERIFIED"); return payments.renew(body.org); });
  // v2 M9: B02 fixed fee (no link to outreach, V17) and the neutral-fund ledger for operators (B05).
  route({ method: "POST", path: kase + "/institutional-billing", summary: "Record an institutional invoice for a case", body: s.obj({
    model: s.enumeration(["PROGRAMME", "BRANCH"]), payerId: s.id,
  }), response: s.mutation, mutate: true, match: true, status: 201 },
    async ({ scope, write, body }) => payments.invoice(scope, write, body));
  route({ method: "GET", path: kase + "/institutional-billing", summary: "Institutional billing for a case", response: s.obj({
    checkedAt: s.timestamp, assignment: s.optional(s.obj({ invoiceId: s.sha, model: s.enumeration(["PROGRAMME", "BRANCH"]),
      payerId: s.id, familyPaise: T.Number(), period: T.String(), amountPaise: T.Number(), state: T.String(), paymentUrl: s.optional(T.String({ maxLength: 2048 })), subscriptionActive: s.optional(T.Boolean()), simulated: s.optional(T.Boolean()) })),
  }) }, async ({ scope }) => payments.billing(scope));
  route({ method: "GET", path: kase + "/institutional-billing/history", summary: "Invoice history for this case or branch", response: s.obj({
    checkedAt: s.timestamp, items: T.Array(s.obj({ id: s.sha, period: T.String(), amountPaise: T.Number(), state: T.String(), simulated: T.Boolean(), paymentUrl: s.optional(T.String({ maxLength: 2048 })) })),
  }) }, async ({ scope }) => payments.history(scope));
  route({ method: "POST", path: kase + "/institutional-billing/collect", summary: "Create a payment link for the institutional invoice", body: s.obj({ invoiceId: s.optional(s.sha) }), response: s.mutation, mutate: true, match: true },
    async ({ scope, write, body }) => payments.collect(scope, write, body.invoiceId));
  route({ method: "POST", path: kase + "/institutional-billing/reconcile", summary: "Record a provider-checked outcome for an uncertain invoice", body: s.obj({
    result: s.enumeration(["PAID", "NOT_CREATED"]), reference: s.str(120), invoiceId: s.optional(s.sha),
  }), response: s.mutation, mutate: true, match: true }, async ({ scope, write, body }) => payments.reconcile(scope, write, body));
  route({ method: "POST", path: kase + "/institutional-billing/subscription", summary: "Stop or resume a branch subscription", body: s.obj({
    active: T.Boolean(),
  }), response: s.mutation, mutate: true, match: true }, async ({ scope, write, body }) => payments.subscription(scope, write, body.active));
  route({ method: "POST", path: kase + "/payments", summary: "Legacy family payment creation is unavailable", body: h.paymentInput, response: s.mutation, mutate: true, match: true, status: 201 },
    async () => { throw new LiRAError(410, "FAMILY_PAYMENT_DISABLED"); });
  route({ method: "GET", path: kase + "/payments", summary: "Payment state for the file", response: h.paymentView }, async ({ scope }) => payments.view(scope));
  route({ method: "POST", path: "/v1/payments/razorpay/webhook", public: true, summary: "Razorpay payment events", body: h.razorpayEvent, response: h.ok },
    async ({ request, body }) => payments.webhook((request as unknown as { rawBody?: Buffer }).rawBody, headerValue(request.headers["x-razorpay-signature"]), body));
  route({ method: "POST", path: kase + "/ledger/accrue", summary: "Accrue neutral-fund entries for verified outreach work", body: s.empty, response: s.mutation, mutate: true, match: true },
    async ({ scope, write }) => ledger.accrue(scope, write));
  route({ method: "GET", path: kase + "/ledger", summary: "Operator ledger for the file", response: h.ledgerView }, async ({ scope }) => ledger.view(scope));
  // v2 M8: AI suggestions through the gateway; a person decides each one. Reviewed scripts need two people.
  route({ method: "POST", path: kase + "/ai-suggestions", summary: "Ask an advisory agent for a suggestion (never applied automatically)", body: h.aiRequest,
    response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) =>
    ai.suggest(scope, write, body.agent, "input" in body ? body.input : undefined));
  route({ method: "GET", path: kase + "/ai-suggestions", summary: "Suggestions and their status", response: h.aiList }, async ({ scope }) => ai.list(scope));
  route({ method: "POST", path: kase + "/ai-suggestions/:suggestionId/decision", summary: "A person accepts or rejects a suggestion", body: h.decisionInput,
    response: s.mutation, mutate: true, match: true }, async ({ scope, write, body, params }) => ai.decide(scope, write, params.suggestionId!, body.accept));
  route({ method: "POST", path: org + "/scripts", summary: "Stage a call or SMS template; the lint runs at once", body: h.scriptInput, response: s.mutation, mutate: true, status: 201 },
    async ({ scope, write, body }) => scripts.stage(scope, write, body));
  route({ method: "POST", path: org + "/scripts/:scriptId/publish", summary: "A second reviewer publishes a staged template", body: h.scriptPublishInput, response: s.mutation, mutate: true },
    async ({ scope, write, body, params }) => scripts.publish(scope, write, params.scriptId!, body.version));
  route({ method: "GET", path: org + "/scripts", summary: "Published templates", response: h.scriptList }, async ({ scope }) => scripts.list(scope.org));
  // v2 M7: borrow asks the loan amount first; sell checks never say "ready to sell" with a red flag open.
  route({ method: "GET", path: kase + "/borrow/first-step", summary: "Loan amount first; small farm loans skip the land packet", response: h.borrowStep },
    async ({ scope }) => core.read(scope, async row => borrowFirstStep(row.material.input)));
  route({ method: "POST", path: kase + "/sell-checks", summary: "Record pack-driven sell checks (land type, ceiling, s.80, preferential right, minors, RCCMS)",
    body: h.sellInput, response: s.mutation, mutate: true, match: true }, async ({ scope, write, body }) =>
    core.write(scope, write, { roles: ["REVIEWER"], match: true, open: true, case: scope.id }, async ctx => {
      const result = { ...sellChecks(body), checkedAt: ctx.now, by: ctx.member.uid };
      ctx.tx.put(pathFor(ctx) + "/sellChecks/latest", { id: "latest", ...result, input: body });
      const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
      ctx.tx.put(pathFor(ctx), next);
      core.audit(ctx, "SELL_CHECKS_RECORDED", result.label);
      return { id: "latest", status: result.label, version: next.version };
    }));
  route({ method: "GET", path: kase + "/sell-checks", summary: "Latest sell checks", response: h.sellResult }, async ({ scope }) =>
    core.read(scope, async (_row, reader) => {
      const row = await reader.get<ReturnType<typeof sellChecks> & { checkedAt: string }>(casePath(scope.org, scope.id) + "/sellChecks/latest");
      if (!row) throw hidden();
      return { label: row.label, red: row.red, unknown: row.unknown, items: row.items, checkedAt: row.checkedAt };
    }));
  // v2 M6: every heir watches; reviewed official events reach all heirs at once with the printed date only.
  route({ method: "POST", path: kase + "/watches", summary: "Make every listed heir a watcher", body: s.empty, response: s.mutation, mutate: true, match: true },
    async ({ scope, write }) => alerts.watchAll(scope, write));
  route({ method: "POST", path: kase + "/official-alerts", summary: "Reviewer enters an official date, outcome or charge; all watchers are told",
    body: h.officialAlertInput, response: s.mutation, mutate: true, match: true, status: 201 }, async ({ scope, write, body }) => alerts.official(scope, write, body));
  route({ method: "GET", path: kase + "/alert-outbox", summary: "Alert deliveries per heir", response: h.outbox }, async ({ scope }) => alerts.outbox(scope));
  route({ method: "GET", path: "/v1/public/index", public: true, summary: "Public case index: name on notice, village, notice date",
    query: s.obj({ village: s.id, q: s.optional(s.str(60)) }), response: h.publicIndex }, async ({ query }) => alerts.publicIndex(query.village, query.q));
  route({ method: "GET", path: "/v1/public/verify-head/:size", public: true, summary: "Signed tree head of a given size",
    query: s.obj({ org: s.id }), response: h.treeHead }, async ({ params, query }) => translog.head(query.org, Number(params.size)));
  route({ method: "GET", path: org + "/audit", summary: "Read controlled audit metadata", query: s.obj({ ...s.resultsPage, caseId: s.optional(s.id) }),
    response: s.paged(s.obj({ id: s.id, kind: s.code, actor: s.id, occurredAt: s.timestamp, caseId: s.optional(s.id), target: s.optional(s.code) })) },
  async ({ scope, query }) => ops.audit(scope, query));
  route({ method: "POST", path: kase + "/retention/hold", summary: "Set reviewed legal hold", body: s.obj({ hold: T.Boolean() }), response: s.mutation, mutate: true, match: true },
    async ({ scope, write, body }) => ops.hold(scope, write, body.hold));
  const runMode = s.enumeration(["DRY_RUN", "EXECUTE"]);
  route({ method: "POST", path: org + "/retention/runs", summary: "Plan or perform scoped working-data retention", mutate: true,
    body: s.obj({ caseId: s.id, mode: runMode, planId: s.optional(s.id) }), response: s.mutation }, async ({ scope, write, body }) => ops.retention(scope, write, body));
  route({ method: "POST", path: org + "/retention/audit", summary: "Plan or perform minimized audit retention", mutate: true,
    body: s.obj({ mode: runMode, planId: s.optional(s.id) }), response: s.mutation }, async ({ scope, write, body }) => ops.pruneAudit(scope, write, body.mode, body.planId));
  route({ method: "POST", path: kase + "/retention/backup", summary: "Export encrypted closed-case metadata", mutate: true, body: s.empty,
    response: s.obj({ ...s.mutation.properties, capsule: s.str(3000), expiresAt: s.timestamp }) }, async ({ scope, write }) => ops.backup(scope, write, scope.id));
  route({ method: "POST", path: kase + "/retention/restore", summary: "Restore approved metadata to existing closed case", mutate: true, match: true,
    body: s.obj({ capsule: T.String({ minLength: 40, maxLength: 3000, pattern: "^[A-Za-z0-9_-]+$" }) }), response: s.mutation },
  async ({ scope, write, body }) => ops.restore(scope, write, scope.id, body.capsule));
  registerUpgradeRoutes(route, upgrades, config, limit, outreach, ai, new MyLand(core, files, statements, keys, telephony), new Guests(core, upgrades, files), new AgentWork(core, ai, upgrades, files), cases);
  await app.ready();
  return app;
}

