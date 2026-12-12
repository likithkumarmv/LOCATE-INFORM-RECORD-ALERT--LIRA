import { parcelKey } from "../../packages/domain/v2/seal.js";
import { maskAadhaar } from "../../packages/evidence/redact.js";
import { realData } from "./config.js";
import { fixtureSource } from "../../fixtures/corpus.js";
import { block, conflict, deny, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { Candidate, CaseEvent, Person, CaseInput, CaseRecord, Comparable, ComparableInput, Fact, Locale, Material,
  OfficialInput, Pack, ReviewInput, SandboxTask, Source, SourceInput, Valuation } from "../../packages/contracts/model.js";
import { explain, publicHelp } from "../../packages/domain/explain.js";
import { caseGuidance, valuationAdvice } from "../../packages/domain/guidance.js";
import { checkPointer, checklist, dateIsReal, day, findings, reviewFact, sourceCurrent } from "../../packages/domain/policy.js";
import { evaluate, rangeCurrent } from "../../packages/domain/valuation.js";
import { priceGate } from "../../packages/domain/invariants.js";
import type { Reader } from "../../packages/firebase/store.js";
import { nextStep } from "../../packs/karnataka.js";
import { casePath, caseRoles, Core, orgPath, pathFor, receipt, type Context, type Identity, type PageInput, type Scope, type WriteInput } from "./core.js";
import { digest, withoutStorage } from "./integrity.js";
import type { Effects } from "./effects.js";

const mutable = { roles: caseRoles, match: true, open: true };
const operator = { ...mutable, roles: ["OPERATOR"] as const };
type StoredRevision = { id: string; snapshot: CaseRecord["material"]; digest: string; stage: string };
const summary = (row: CaseRecord) => ({
  id: row.id, goal: row.material.input.goal, locale: row.material.input.locale, locality: row.material.input.locality,
  stage: row.stage, revision: row.revision, version: row.version, updatedAt: row.updatedAt, packVersion: row.material.packVersion,
});
const sourceRow = (source: Source) => withoutStorage(source);
const dateAllowed = (value: string, now: string) => dateIsReal(value) && value <= day(now);

export class Cases {
  constructor(readonly core: Core, private readonly effects: Effects) {}

  async create(identity: Identity, request: WriteInput, input: CaseInput) {
    if (this.core.config.mode === "HOSTED_FIXTURE" && !["ka-demo", "ka-closed"].includes(input.locality)) throw block("UNKNOWN_FIXTURE_LOCALITY");
    // Outside practice mode every case names its land, or a second case could quietly replace a disputed one.
    if (!input.parcel && this.core.config.mode !== "EMULATOR") throw block("PARCEL_REQUIRED");
    return this.core.write(identity, request, { roles: ["OPERATOR"] }, async ctx => {
      const pack = await this.core.pack(ctx.tx, ctx.org, input.locality, ctx.now);
      const id = this.core.ids();
      const parcelPath = input.parcel ? orgPath(ctx.org) + "/parcels/" + parcelKey(input.parcel) : undefined;
      const earlier = parcelPath ? (await ctx.tx.get<{ caseIds: string[] }>(parcelPath))?.caseIds ?? [] : [];
      for (const other of earlier) {
        const row = await ctx.tx.get<CaseRecord>(casePath(ctx.org, other));
        if (!row) continue;
        if (row.material.input.goal === input.goal && !["CLOSED", "WITHDRAWN"].includes(row.stage)) throw conflict("PARCEL_HAS_OPEN_CASE");
        if (await this.objected(ctx.tx, ctx.org, other)) throw conflict("PARCEL_HAS_OBJECTION");
      }
      if (parcelPath) ctx.tx.put(parcelPath, { id: parcelPath.split("/").at(-1), caseIds: [...earlier, id].slice(-50) });
      const row: CaseRecord = {
        id, assigned: [identity.uid], version: 1, revision: 1, stage: "DRAFT",
        material: { input, packVersion: pack?.version ?? null, sources: [], facts: [], comparables: [], valuationId: null },
        legalHold: false, createdAt: ctx.now, updatedAt: ctx.now,
      };
      this.core.saveRevision(ctx, row, true);
      this.core.audit({ ...ctx, id }, "CASE_CREATED");
      return receipt(row);
    });
  }

  private async objected(reader: Reader, org: string, caseId: string) {
    const people = await reader.list<Person>(casePath(org, caseId) + "/persons", { limit: 41 });
    const freezes = await reader.list<{ liftedAt?: string }>(casePath(org, caseId) + "/freezes", { limit: 100 });
    return people.some(person => person.contactStatus === "OBJECTION_PENDING" || person.contactStatus === "HEARD_DISPUTED") || freezes.some(freeze => !freeze.liftedAt);
  }

  async get(scope: Scope) {
    return this.core.read(scope, async (row, reader, now) => {
      const pack = await this.core.pack(reader, scope.org, row.material.input.locality, now);
      const help = this.core.help();
      const plan = checklist(row.material, pack, now);
      return { ...summary(row), purpose: row.material.input.purpose, consentVersion: row.material.input.consentVersion,
        sourceCount: row.material.sources.length, readiness: plan.readiness, nextActionCode: plan.questionCode,
        checkedAt: now, help: publicHelp(help, row.material.input.locale, now) };
    });
  }

  async list(identity: Identity, input: PageInput) {
    return this.core.store.transaction(async tx => {
      // Central and safety staff may already open any case; listing them gives their review queue something to start from.
      const member = await this.core.member(tx, identity, [...caseRoles, "CENTRAL_REVIEWER", "SAFETY_LEAD"]);
      const everyCase = !caseRoles.includes(member.role);
      const page = await this.core.page<CaseRecord>(tx, orgPath(identity.org) + "/cases", input,
        digest([identity.org, identity.uid, "cases"]), this.core.clock(), everyCase ? undefined : [["assigned", "array-contains", identity.uid]], "updatedAt", row => row.updatedAt);
      const { rows, ...meta } = page;
      return { ...meta, items: rows.filter(row => row.stage !== "WITHDRAWN").map(summary) };
    });
  }

  async patch(scope: Scope, request: WriteInput, input: Partial<CaseInput> & { refreshPack?: boolean }) {
    return this.core.write(scope, request, { ...operator, roles: ["OPERATOR"], case: scope.id }, async ctx => {
      const current = ctx.record!;
      const { refreshPack, ...changes } = input;
      const merged = { ...current.material.input, ...changes };
      if (this.core.config.mode === "HOSTED_FIXTURE" && !["ka-demo", "ka-closed"].includes(merged.locality)) throw block("UNKNOWN_FIXTURE_LOCALITY");
      if (changes.locality && changes.locality !== current.material.input.locality && current.material.sources.length) throw block("LOCALITY_PINNED_TO_EVIDENCE");
      const pack = await this.core.pack(ctx.tx, ctx.org, merged.locality, ctx.now);
      const material = { ...current.material, input: merged, valuationId: null,
        packVersion: refreshPack || changes.locality ? pack?.version ?? null : current.material.packVersion };
      const next = this.core.revise(ctx, current, material, pack);
      this.core.audit(ctx, "CASE_SCOPE_UPDATED");
      return receipt(next);
    });
  }

  async transition(scope: Scope, request: WriteInput, action: "CLOSED" | "WITHDRAWN") {
    const member = await this.core.member(this.core.store, scope, ["OPERATOR", "ADMIN"]);
    return this.core.write(scope, request, { roles: [member.role], case: scope.id, assigned: member.role !== "ADMIN", open: true, match: true }, async ctx => {
      const row = ctx.record!;
      if (await this.objected(ctx.tx, ctx.org, scope.id)) throw block("OBJECTION_STANDS");
      const pack = await this.core.pack(ctx.tx, ctx.org, row.material.input.locality, ctx.now);
      const next = this.core.revise(ctx, { ...row, closedAt: ctx.now, assigned: action === "WITHDRAWN" ? [] : row.assigned },
        { ...row.material, valuationId: null }, pack, action);
      this.core.audit(ctx, action === "WITHDRAWN" ? "CASE_ACCESS_WITHDRAWN" : "CASE_CLOSED");
      return receipt(next);
    });
  }

  async assign(scope: Scope, request: WriteInput, assigned: string[]) {
    return this.core.write(scope, request, { roles: ["ADMIN"], case: scope.id, assigned: false, open: true, match: true }, async ctx => {
      await Promise.all(assigned.map(uid => this.core.member(ctx.tx, { org: ctx.org, uid }, caseRoles)));
      const row = ctx.record!;
      const pack = await this.core.pack(ctx.tx, ctx.org, row.material.input.locality, ctx.now);
      const next = this.core.revise(ctx, { ...row, assigned }, { ...row.material, valuationId: null }, pack, row.stage);
      this.core.audit(ctx, "CASE_ASSIGNMENT_UPDATED");
      return receipt(next);
    });
  }

  async checkUpload(scope: Scope) {
    if (!this.core.config.raw || this.core.config.mode === "HOSTED_FIXTURE") throw new LiRAError(415, "RAW_UPLOAD_DISABLED");
    await this.core.read(scope, async (row, _reader, _now, member) => {
      if (member.role !== "OPERATOR") throw deny();
      this.core.openCase(row);
    });
  }

  async addFixture(scope: Scope, request: WriteInput, fixtureId: string) {
    if (realData(this.core.config.mode)) throw block("FIXTURES_DISABLED");
    return this.core.write(scope, request, { ...operator, roles: ["OPERATOR"], case: scope.id }, async ctx => {
      const id = this.core.ids();
      const seed = fixtureSource(fixtureId, day(ctx.now), id);
      if (!seed) throw hidden();
      return this.addSource(ctx, id, seed.input, 1, "FIXTURE_ONLY");
    });
  }

  async addManual(scope: Scope, request: WriteInput, input: SourceInput & { pages: number; attested: true }) {
    if (this.core.config.mode === "HOSTED_FIXTURE") throw block("FIXTURE_INPUT_REQUIRED");
    return this.core.write(scope, request, { ...operator, roles: ["OPERATOR"], case: scope.id }, async ctx => {
      const { pages, attested, ...source } = input;
      if (!attested) throw block("ATTESTATION_REQUIRED");
      return this.addSource(ctx, this.core.ids(), source, pages, "MANUAL_ATTESTATION");
    });
  }

  async addSource(ctx: Context, id: string, input: SourceInput, pages: number, assurance: Source["assurance"], sha256?: string) {
    const row = ctx.record!;
    if (!dateAllowed(input.issuedOn, ctx.now)) throw block("INVALID_SOURCE_DATE");
    if (row.material.sources.length >= 32) throw block("CASE_SOURCE_LIMIT");
    if (assurance === "FIXTURE_ONLY" && row.material.sources.some(source => source.reference === input.reference && source.version === input.version)) throw conflict("SOURCE_VERSION_EXISTS");
    const masked = { ...input, issuer: maskAadhaar(input.issuer), reference: maskAadhaar(input.reference), dateText: maskAadhaar(input.dateText) }; // V11
    const source: Source = { ...masked, id, pages, observedAt: ctx.now, checkedAt: ctx.now, assurance,
      custody: sha256 ? "DESK_TRANSIENT" : "STRUCTURED_ONLY", ...(sha256 ? { sha256 } : {}) };
    const pack = await this.core.pack(ctx.tx, ctx.org, row.material.input.locality, ctx.now);
    const next = this.core.revise(ctx, row, { ...row.material, sources: [...row.material.sources, source], valuationId: null }, pack);
    ctx.tx.create(pathFor(ctx) + "/sources/" + id, source);
    this.core.audit(ctx, "SOURCE_METADATA_ADDED", id);
    return { ...receipt(next), id, status: "SOURCE_METADATA_RECORDED" };
  }

  async source(scope: Scope, sourceId: string) {
    return this.core.read(scope, async (row, _reader, now) => {
      const source = row.material.sources.find(source => source.id === sourceId);
      if (!source) throw hidden();
      const seed = source.assurance === "FIXTURE_ONLY" ? fixtureSource(source.reference, day(source.issuedOn), source.id) : undefined;
      return { source: sourceRow(source), checkedAt: now, candidates: seed?.candidates ?? [] as Candidate[] };
    });
  }

  async sources(scope: Scope, requestedRevision?: number) {
    return this.core.read(scope, async (row, reader, now) => {
      const material = await this.material(reader, scope, row, requestedRevision);
      const currentPack = await this.core.pack(reader, scope.org, material.input.locality, now);
      const pack = currentPack?.version === material.packVersion ? currentPack : undefined;
      return {
        revision: requestedRevision ?? row.revision, evaluatedAt: now, packVersion: pack?.version ?? null,
        items: material.sources.map(source => ({
          source: sourceRow(source),
          freshness: pack ? sourceCurrent(source, pack, now) ? "CURRENT" : "STALE" : "PACK_UNAVAILABLE",
          reviewedFields: material.facts.filter(fact => fact.pointer.sourceId === source.id)
            .map(({ fieldCode, pointer, state, reason }) => ({ fieldCode, pointer, state, reason })),
        })),
      };
    });
  }

  async review(scope: Scope, request: WriteInput, entries: ReviewInput[]) {
    return this.core.write(scope, request, { ...mutable, case: scope.id }, async ctx => {
      if (ctx.member.role !== "REVIEWER" && entries.some(entry => entry.state === "CONFIRMED_FROM_SOURCE" || entry.state === "REJECTED")) throw deny();
      const row = ctx.record!;
      const byPointer = (input: ReviewInput) => digest([input.fieldCode, input.pointer.sourceId, input.pointer.pageIndex, input.pointer.field ?? input.pointer.bounds]);
      const map = new Map(row.material.facts.map(fact => [byPointer(fact), fact]));
      const batch = new Set<string>();
      const fresh: Fact[] = [];
      for (const raw of entries) {
        const entry = { ...raw, original: maskAadhaar(raw.original) }; // V11
        const source = row.material.sources.find(source => source.id === entry.pointer.sourceId);
        if (!source) throw hidden();
        if (!checkPointer(entry, source)) throw block("INVALID_EVIDENCE_POINTER");
        const key = byPointer(entry);
        if (batch.has(key)) throw block("DUPLICATE_EVIDENCE_POINTER");
        batch.add(key);
        if (this.core.config.mode === "HOSTED_FIXTURE") {
          const allowed = fixtureSource(source.reference, day(source.issuedOn), source.id)?.candidates.some(candidate =>
            byPointer({ ...candidate, state: entry.state }) === key && entry.original === candidate.original);
          if (!allowed) throw block("FIXTURE_INPUT_REQUIRED");
        }
        if (source.kind === "RELATIONSHIP" && entry.state === "CONFIRMED_FROM_SOURCE" && source.assurance !== "AUTHORIZED_VERIFIED_SOURCE") throw block("RELATIONSHIP_REQUIRES_INDEPENDENT_SOURCE");
        if (ctx.member.role !== "REVIEWER" && map.get(key)?.state === "CONFIRMED_FROM_SOURCE") throw deny();
        const fact = reviewFact(entry, ctx.member.uid, this.core.ids(), ctx.now);
        map.set(key, fact);
        fresh.push(fact);
      }
      if (map.size > 64) throw block("CASE_FACT_LIMIT");
      const pack = await this.core.pack(ctx.tx, ctx.org, row.material.input.locality, ctx.now);
      const next = this.core.revise(ctx, row, { ...row.material, facts: [...map.values()], valuationId: null }, pack);
      for (const fact of fresh) ctx.tx.create(pathFor(ctx) + "/facts/" + fact.id, fact);
      for (const finding of findings(next.material)) {
        const id = digest([next.revision, finding.findingId]);
        ctx.tx.create(pathFor(ctx) + "/findings/" + id, { ...finding, id, revision: next.revision });
      }
      this.core.audit(ctx, "FACTS_REVIEWED");
      return receipt(next);
    });
  }

  private async material(reader: Reader, scope: Scope, record: CaseRecord, version?: number) {
    if (version === undefined || version === record.revision) return record.material;
    const revision = await reader.get<StoredRevision>(casePath(scope.org, scope.id) + "/revisions/" + version);
    if (!revision) throw hidden();
    return revision.snapshot;
  }

  async projection(scope: Scope, kind: "findings" | "checklist" | "explanation", options: { locale?: Locale; revision?: number }) {
    return this.core.read(scope, async (row, reader, now) => {
      const material = await this.material(reader, scope, row, options.revision);
      const pack = await this.core.pack(reader, scope.org, material.input.locality, now);
      const revision = options.revision ?? row.revision;
      if (kind === "findings") return { revision, checkedAt: now, items: findings(material) };
      const plan = checklist(material, pack, now);
      const locale = options.locale ?? material.input.locale;
      const guidance = caseGuidance(material, pack, plan, locale, now);
      const borrowingValuation = await this.borrowingValuation(reader, scope, material, plan.packVersion ? pack : undefined, revision, now, locale);
      if (kind === "checklist") return { revision, ...plan, guidance, borrowingValuation };
      const help = this.core.help();
      return { revision, ...explain(material, pack, locale, now, help, plan), guidance, borrowingValuation };
    });
  }

  private async borrowingValuation(reader: Reader, scope: Scope, material: Material, pack: Pack | undefined, revision: number, now: string, locale: Locale) {
    if (material.input.goal !== "borrow") return null;
    if (!material.valuationId) return { status: "NOT_EVALUATED", result: null };
    const result = await reader.get<Valuation>(casePath(scope.org, scope.id) + "/valuations/" + material.valuationId);
    if (!result || result.reviewedRevision !== revision) return { status: "RECHECK_REQUIRED", result: null };
    if (result.status === "RANGE") {
      if (!this.core.config.numeric || realData(this.core.config.mode)) {
        return { status: "NUMERIC_RELEASE_PAUSED", result: null };
      }
      if (!rangeCurrent(result, material, pack, revision, now)) {
        return { status: "RECHECK_REQUIRED", result: null };
      }
    }
    return { status: "EVALUATED", result: withoutStorage(result),
      advice: result.status === "ABSTAINED" ? valuationAdvice(result.reason, locale) : null };
  }

  async recompute(scope: Scope, match: string | undefined) {
    return this.core.read(scope, async (row, reader, now) => {
      this.core.assertVersion(row, match);
      const pack = await this.core.pack(reader, scope.org, row.material.input.locality, now);
      return { revision: row.revision, checklist: checklist(row.material, pack, now), findings: findings(row.material) };
    });
  }

  async comparable(scope: Scope, request: WriteInput, input: ComparableInput) {
    return this.core.write(scope, request, { ...operator, roles: ["OPERATOR"], case: scope.id }, async ctx => {
      const row = ctx.record!;
      if (this.core.config.mode === "HOSTED_FIXTURE") throw block("FIXTURE_INPUT_REQUIRED");
      if (!row.material.sources.some(source => source.id === input.sourceId && source.kind === "SALE_COMPARABLE")) throw hidden();
      if (!dateAllowed(input.completedOn, ctx.now) || row.material.comparables.length >= 40) throw block("INVALID_COMPARABLE_OR_LIMIT");
      const id = this.core.ids();
      const item: Comparable = { ...input, id, state: "PENDING", reason: "UNREVIEWED" };
      return this.updateComparable(ctx, item);
    });
  }

  async comparableReview(scope: Scope, request: WriteInput, comparableId: string, decision: { include: boolean; reason: string }) {
    return this.core.write(scope, request, { ...mutable, roles: ["REVIEWER"], case: scope.id }, async ctx => {
      const item = ctx.record!.material.comparables.find(row => row.id === comparableId);
      if (!item) throw hidden();
      return this.updateComparable(ctx, { ...item, state: decision.include ? "INCLUDED" : "EXCLUDED", reason: decision.reason, reviewedBy: scope.uid });
    });
  }

  private async updateComparable(ctx: Context, item: Comparable) {
    const row = ctx.record!;
    const pack = await this.core.pack(ctx.tx, ctx.org, row.material.input.locality, ctx.now);
    const rows = row.material.comparables.filter(other => other.id !== item.id);
    const next = this.core.revise(ctx, row, { ...row.material, comparables: [...rows, item], valuationId: null }, pack);
    ctx.tx.create(pathFor(ctx) + "/comparables/" + item.id + "-" + next.revision, item);
    this.core.audit(ctx, "COMPARABLE_UPDATED", item.id);
    return { ...receipt(next), id: item.id, status: item.state };
  }

  async valuation(scope: Scope, request: WriteInput, ids?: string[], guidanceValuePaise?: string) {
    return this.core.write(scope, request, { ...mutable, case: scope.id }, async ctx => {
      const row = ctx.record!;
      const pack = await this.core.pack(ctx.tx, ctx.org, row.material.input.locality, ctx.now);
      const comparables = ids ? row.material.comparables.filter(item => ids.includes(item.id)) : row.material.comparables;
      if (ids && ids.length !== comparables.length) throw hidden();
      const id = this.core.ids();
      const people = await ctx.tx.list<Person>(pathFor(ctx) + "/persons", { limit: 41 });
      const rules = await ctx.tx.get<{ contactList: { personId: string }[] }>(pathFor(ctx) + "/heirs/rules");
      const gate = priceGate(people, new Set(rules?.contactList.map(item => item.personId) ?? people.map(person => person.id)));
      // The approved result will be pinned to the material revision that introduces it.
      const result = evaluate({ ...row.material, comparables }, pack, row.revision + 1, id, ctx.now,
        this.core.config.numeric, !realData(this.core.config.mode), gate, guidanceValuePaise);
      const next = this.core.revise(ctx, row, { ...row.material, valuationId: id }, pack);
      ctx.tx.create(pathFor(ctx) + "/valuations/" + id, result);
      this.core.audit(ctx, "VALUATION_EVALUATED", id);
      return { ...receipt(next), id, status: result.status };
    });
  }

  async valuations(scope: Scope, id: string) {
    return this.core.read(scope, async (_row, reader) => {
      const valuation = await reader.get<Valuation>(casePath(scope.org, scope.id) + "/valuations/" + id);
      if (!valuation) throw hidden();
      if (valuation.status === "RANGE" && (!this.core.config.numeric || realData(this.core.config.mode))) throw block("NUMERIC_RELEASE_PAUSED");
      return withoutStorage(valuation);
    });
  }

  async official(scope: Scope, request: WriteInput, input: OfficialInput) {
    return this.core.write(scope, request, { ...operator, roles: ["OPERATOR"], case: scope.id }, async ctx => {
      const current = ctx.record!;
      const source = current.material.sources.find(row => row.id === input.sourceId);
      if (!source) throw hidden();
      if (source.kind !== input.kind && !(input.kind === "REQUEST" && source.kind === "OFFICIAL_STATUS")) throw block("OFFICIAL_SOURCE_TYPE_REQUIRED");
      const id = digest([source.issuer, source.reference, source.version]);
      const path = pathFor(ctx) + "/events/" + id;
      const known = await ctx.tx.get<CaseEvent>(path);
      if (known) {
        if (known.eventKind !== input.kind || known.disposition !== input.disposition || known.timezone !== input.timezone) throw conflict("SOURCE_EVENT_CONFLICT");
        return { id, status: known.state };
      }
      const event: CaseEvent = { id, kind: "VERIFIED_SOURCE_UPDATE", state: "PENDING", createdAt: ctx.now, createdBy: scope.uid,
        source, eventKind: input.kind, disposition: input.disposition, ...(input.timezone ? { timezone: input.timezone } : {}) };
      ctx.tx.create(path, event);
      this.core.audit(ctx, "SOURCE_EVENT_SUBMITTED", id);
      return { id, status: event.state };
    });
  }

  async verify(scope: Scope, request: WriteInput, eventId: string, confirmed: boolean) {
    return this.core.write(scope, request, { ...mutable, roles: ["REVIEWER"], case: scope.id }, async ctx => {
      const path = pathFor(ctx) + "/events/" + eventId;
      const event = await ctx.tx.get<CaseEvent>(path);
      if (!event || event.kind !== "VERIFIED_SOURCE_UPDATE") throw hidden();
      if (event.createdBy === scope.uid) throw deny();
      if (event.state !== "PENDING") throw conflict("SOURCE_EVENT_ALREADY_REVIEWED");
      const source = event.source!;
      const updated: CaseEvent = { ...withoutStorage(event), state: confirmed ? "VERIFIED" : "REJECTED",
        reviewer: scope.uid, checkedAt: ctx.now,
        source: { ...source, checkedAt: ctx.now, assurance: confirmed && source.assurance !== "FIXTURE_ONLY" ? "AUTHORIZED_VERIFIED_SOURCE" : source.assurance },
      };
      ctx.tx.put(path, updated);
      this.core.audit(ctx, "SOURCE_EVENT_REVIEWED", eventId);
      return { id: eventId, status: updated.state };
    });
  }

  async reminder(scope: Scope, request: WriteInput, input: { dueAt: string; label: NonNullable<CaseEvent["label"]> }) {
    return this.core.write(scope, request, { ...operator, roles: ["OPERATOR"], case: scope.id }, async ctx => {
      if (!dateIsReal(day(input.dueAt)) || !Number.isFinite(Date.parse(input.dueAt)) ||
        Date.parse(input.dueAt) < Date.parse(ctx.now)) throw block("INVALID_INTERNAL_DUE_DATE");
      const id = this.core.ids();
      ctx.tx.create(pathFor(ctx) + "/events/" + id, { id, kind: "INTERNAL_REMINDER", state: "SCHEDULED",
        createdBy: scope.uid, createdAt: ctx.now, label: input.label, dueAt: new Date(input.dueAt).toISOString() } satisfies CaseEvent);
      this.core.audit(ctx, "REMINDER_SCHEDULED", id);
      return { id, status: "SCHEDULED" };
    });
  }

  async history(scope: Scope, query: PageInput, alerts: boolean) {
    return this.core.read(scope, async (row, reader, now) => {
      const events = casePath(scope.org, scope.id) + "/events";
      const page = await this.core.page<CaseEvent>(reader, events,
        query, digest([scope.org, scope.uid, scope.id, alerts]), now, undefined, "createdAt", row => row.createdAt);
      const [currentPack, [reminder], [verified], [handoff]] = await Promise.all([
        this.core.pack(reader, scope.org, row.material.input.locality, now),
        reader.list<CaseEvent>(events, { filters: [["state", "==", "SCHEDULED"]], order: "dueAt", limit: 1 }),
        reader.list<CaseEvent>(events, { filters: [["state", "==", "VERIFIED"]], order: "checkedAt", direction: "desc", limit: 1 }),
        reader.list<SandboxTask>(orgPath(scope.org) + "/sandboxInbox", {
          filters: [["caseId", "==", scope.id]], order: "createdAt", direction: "desc", limit: 1,
        }),
      ]);
      const pack = currentPack?.version === row.material.packVersion ? currentPack : undefined;
      const help = publicHelp(this.core.help(), row.material.input.locale, now);
      const projectReminder = (event: CaseEvent) => ({
        id: event.id, kind: "INTERNAL_REMINDER", state: event.state, label: event.label,
        internalDueAt: event.dueAt, createdAt: event.createdAt, due: event.dueAt! <= now,
      });
      const projectSource = (event: CaseEvent) => {
        const source = event.source!;
        const state = event.state !== "VERIFIED" ? "UNVERIFIED" : event.disposition === "UNAVAILABLE" ? "UNAVAILABLE" :
          event.disposition === "CONFLICT" ? "CONFLICT" : pack && sourceCurrent(source, pack, now) ? "CURRENT" : "STALE";
        return { id: event.id, kind: "VERIFIED_SOURCE_UPDATE", eventKind: event.eventKind, state: event.state, availability: state,
          issuer: source.issuer, sourceId: source.id, sourceVersion: source.version, sourceDateText: source.dateText, issuedOn: source.issuedOn,
          observedAt: source.observedAt, createdAt: event.createdAt, checkedAt: event.checkedAt ?? null,
          timezone: event.timezone ?? null, evidence: source.assurance, nextStep: state === "CURRENT" ? null : help.alternate };
      };
      const projected = page.rows.map(event => event.kind === "INTERNAL_REMINDER" ? projectReminder(event) : projectSource(event));
      return { items: alerts ? projected.filter(item => "due" in item ? item.due : item.state !== "REJECTED") : projected,
        cursor: page.cursor, readyAt: page.readyAt, help, nextStep: nextStep[checklist(row.material, pack, now).questionCode][row.material.input.locale],
        followUp: {
          nextReminder: reminder ? projectReminder(reminder) : null,
          latestVerifiedSource: verified ? projectSource(verified) : null,
          latestSandboxHandoff: handoff ? await this.handoffSummary(reader, scope, row, handoff, now) : null,
        },
      };
    });
  }

  private async handoffSummary(reader: Reader, scope: Scope, row: CaseRecord, task: SandboxTask, now: string) {
    const { status, receipt } = await this.effects.handoffState({ org: scope.org, now, tx: reader, record: row }, task);
    return { id: task.actionId, kind: "SANDBOX_HANDOFF", environment: task.environment, status,
      createdAt: task.createdAt, expiresAt: task.expiresAt,
      receipt: receipt ? { kind: receipt.kind, receivedAt: receipt.receivedAt } : null };
  }
}

