import { block, conflict, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { CaseRecord, Person, Role } from "../../packages/contracts/model.js";
import { unreached } from "../../packages/domain/invariants.js";
import { normalizeNumber } from "../../packages/domain/numberProvenance.js";
import type { ContactKeys, TelephonyPort } from "../../packages/domain/ports.js";
import { canonical } from "../../packages/domain/statements.js";
import { diffDocument, type DocFields, type docTypes } from "../../packages/domain/v2/documents.js";
import { legalGates } from "../../packages/domain/v2/gates.js";
import { assurance, checklist, exceptions, limits, priceWarnings, transferCost, treeMismatch, type Filing } from "../../packages/domain/v2/filing.js";
import { buyout, priceReadiness, reconcile, type HeirConsensus, type PriceInput, type SpatialInput } from "../../packages/domain/v2/land.js";
import { neutralShare, operatorPay, tiers, upiLink, type Tier } from "../../packages/domain/v2/money.js";
import { certificate, disclaimer, istNow, parcelKey as parcelHash, sealOf, sha256, type Parcel } from "../../packages/domain/v2/seal.js";
import { guardText, ocrImage } from "./adapters/ocr.js";
import { casePath, Core, orgPath, type Context, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { Files } from "./files.js";
import type { Outreach } from "./outreach.js";
import type { Statements } from "./statements.js";
import type { TransLog } from "./translog.js";

export interface Profile {
  landRegistryType: "BHOOMI_RTC" | "ESWATHU_GP" | "EAASTHI_URBAN"; ulpin?: string; fruitsFarmerId?: string; agricultural: boolean;
  forgerySuspected: boolean; notarisedRelinquishment: boolean; willShareOverOneThird: boolean; deceasedUnmutated: boolean;
}
export interface SpatialBody extends Omit<SpatialInput, "registry"> {
  soilClass: "DRY" | "WET" | "GARDEN"; irrigation: PriceInput["irrigation"]; roadAccess: PriceInput["roadAccess"]; ptclGrantFlag: boolean;
  col11EncumbranceInr: number; col12CultivatorMismatch: boolean; dishaankGpsPin?: { lat: number; lng: number; accuracyMeters: number }; parcel?: Parcel;
}
export interface PriceBody { guidancePerAcreInr: number; guidanceSource: string; localCompRatio: number | null; nComps: number }
export interface WatchBody extends Parcel { phone: string; preferredLanguage: "kn" | "en" | "ta" | "te" | "mr"; relationshipClaimed: string; consent: true }
export const packTypes = ["VAO_POUTHI", "BANK_COLLATERAL", "DLSA_APPEAL", "POSTAL", "ADVOCATE_EXCEPTION"] as const;
export type PackType = typeof packTypes[number];

const defaults: Profile = { landRegistryType: "BHOOMI_RTC", agricultural: true, forgerySuspected: false, notarisedRelinquishment: false, willShareOverOneThird: false, deceasedUnmutated: false };
const staff: Role[] = ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER", "SAFETY_LEAD"];

/** The upgrade's additive records. Everything here sits beside the v1 data and changes none of it. */
export class Upgrades {
  constructor(readonly core: Core, private readonly files: Files, private readonly outreach: Outreach, private readonly statements: Statements,
    private readonly translog: TransLog, private readonly keys: ContactKeys, private readonly telephony: TelephonyPort) {}

  private at(org: string, caseId: string, rest: string) { return casePath(org, caseId) + "/" + rest; }
  private bump(ctx: Context, caseId: string, kind: string, target?: string) {
    const next = { ...ctx.record!, version: ctx.record!.version + 1, updatedAt: ctx.now };
    ctx.tx.put(casePath(ctx.org, caseId), next);
    this.core.audit(ctx, kind, target);
    return next.version;
  }
  private write(scope: Scope, request: WriteInput, roles: Role[], run: (ctx: Context) => Promise<{ id: string; status: string }>) {
    return this.core.write(scope, request, { roles, match: true, open: true, case: scope.id }, async ctx => {
      const made = await run(ctx);
      return { ...made, version: this.bump(ctx, scope.id, made.status, made.id) };
    });
  }

  /** Everything the Land, Documents and Price screens show. Price figures are worked out on every read, so a new dispute hides them at once. */
  async view(scope: Scope) {
    return this.core.read(scope, async (row, reader, now) => {
      const state = await this.files.state(reader, scope.org, scope.id);
      const [profileRow, spatial, price, documents, holds, mutation, family, superflow] = await Promise.all([
        reader.get<Profile>(this.at(scope.org, scope.id, "v2/profile")), reader.get<SpatialBody>(this.at(scope.org, scope.id, "v2/spatial")),
        reader.get<PriceBody>(this.at(scope.org, scope.id, "v2/price")), reader.list<{ id: string }>(this.at(scope.org, scope.id, "documents"), { limit: 60 }),
        reader.list<{ id: string; code: string; releasedAt?: string }>(this.at(scope.org, scope.id, "holds"), { limit: 60 }),
        reader.list<{ id: string }>(this.at(scope.org, scope.id, "postMutation"), { limit: 20 }),
        reader.get<{ answers: { religion?: string; acquisition?: string; priorPartition?: string; will?: string } }>(this.at(scope.org, scope.id, "heirs/family")),
        reader.get<{ decision: string; at: string }>(this.at(scope.org, scope.id, "v2/superflow")),
      ]);
      const profile: Profile = { ...defaults, ...profileRow };
      const listed = new Set(state.rules?.contactList.map(item => item.personId) ?? []);
      const notReached = state.people.some(person => listed.has(person.id) && unreached(person));
      const gates = legalGates({ ...family?.answers, ...profile, hasMinorHeir: state.people.some(person => person.minor),
        anyHeirNotReached: notReached, anyHeirProtected: state.people.some(person => person.protected) });
      const disputed = state.people.some(person => person.contactStatus === "HEARD_DISPUTED" || person.contactStatus === "OBJECTION_PENDING")
        || state.freezes.some(freeze => !freeze.liftedAt) || holds.some(hold => !hold.releasedAt);
      const heirsStatus: HeirConsensus = disputed ? "DISPUTED" : !state.rules || notReached ? "UNREACHED" : profile.deceasedUnmutated ? "DECEASED_UNMUTATED" : "ALL_CONFIRMED";
      const reconciliation = spatial ? reconcile({ ...spatial, registry: profile.landRegistryType }) : null;
      const [filingRow, visits] = await Promise.all([reader.get<Filing>(this.at(scope.org, scope.id, "v2/filing")),
        reader.list<{ id: string; personId: string; confirmedBy?: string }>(this.at(scope.org, scope.id, "visitChecks"), { limit: 100 })]);
      const filing: Filing = filingRow ?? {};
      const faults = exceptions(filing, spatial ?? {});
      const visited = new Set(visits.filter(visit => visit.confirmedBy).map(visit => visit.personId));
      const heirs = state.people.filter(person => !person.protected).map(person => ({ token: person.displayToken, assurance: assurance(person.contactStatus, visited.has(person.id)) }));
      // A recorded title defect blocks every figure, whatever the heirs have said.
      const spoiled = faults.some(fault => fault.blocks);
      const result = spatial && price ? priceReadiness({ ...spatial, landClass: spatial.soilClass, ...price, heirsStatus, ptclFlag: spatial.ptclGrantFlag,
        existingEncumbranceInr: spatial.col11EncumbranceInr, eswathuForm11B: spatial.eswathuForm === "FORM_11B", titleDefect: spoiled }) : null;
      const loan = row.material.input.loanAmountPaise;
      const confirmed = state.people.filter(person => person.contactStatus === "HEARD_CONFIRMED").length;
      return { version: row.version, checkedAt: now, parcel: row.material.input.parcel ?? spatial?.parcel ?? null, profile, spatial: spatial ?? null, reconciliation, price: price ?? null, heirsStatus, result,
        buyout: result ? buyout(result, confirmed) : null, gates, documents, holds, postMutation: mutation, superflow: superflow ?? null, disclaimer,
        filing, checklist: checklist(filing), exceptions: faults, heirs, limits, treeMismatch: treeMismatch(filing, state.people.length),
        priceWarnings: priceWarnings({ agricultural: profile.agricultural, ...(loan ? { loanInr: Number(loan) / 100 } : {}) }),
        transferCost: result && !result.hardBlock && result.realizableMidInr ? transferCost(result.realizableMidInr) : null };
    }, staff);
  }

  async profile(scope: Scope, request: WriteInput, input: Profile) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/profile"), { id: "profile", ...input });
      return { id: "profile", status: "LAND_PROFILE_SAVED" };
    });
  }

  /** Saving the parcel also checks the watchlist: a match holds the file and tells the subscriber that a file was opened, nothing more. */
  async spatial(scope: Scope, request: WriteInput, input: SpatialBody) {
    let sends: (() => Promise<unknown>)[] = [];
    const receipt = await this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      sends = [];
      const hash = input.parcel ? parcelHash(input.parcel) : undefined;
      const watchers = hash ? await ctx.tx.list<{ id: string; cipher: string }>(orgPath(ctx.org) + "/watchlist", { filters: [["parcelLookupHash", "==", hash]], limit: 20 }) : [];
      const fresh: typeof watchers = [];
      for (const watcher of watchers) if (!await ctx.tx.get(this.at(ctx.org, scope.id, "holds/watch-" + watcher.id))) fresh.push(watcher);
      for (const watcher of fresh) {
        const to = await this.keys.open(watcher.cipher);
        ctx.tx.create(this.at(ctx.org, scope.id, "holds/watch-" + watcher.id), { id: "watch-" + watcher.id, code: "WATCHLIST_HEIR_DETECTED", at: ctx.now });
        sends.push(() => this.telephony.sendSms({ templateId: "WATCHLIST_KN", vars: {}, to, attemptToken: "watch-" + watcher.id }));
      }
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/spatial"), { id: "spatial", ...input });
      return { id: "spatial", status: "SPATIAL_RECORD_SAVED" };
    });
    for (const send of sends) await send();
    return receipt;
  }

  /** The papers and office steps staff have seen. A family tree that disagrees with the declared list holds the file. */
  async filing(scope: Scope, request: WriteInput, input: Filing) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      const people = await ctx.tx.list<Person>(this.at(ctx.org, scope.id, "persons"), { limit: 41 });
      const path = this.at(ctx.org, scope.id, "holds/family-tree");
      const hold = await ctx.tx.get<{ releasedAt?: string }>(path);
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/filing"), { id: "filing", ...input });
      if (treeMismatch(input, people.length)) ctx.tx.put(path, { id: "family-tree", code: "FAMILY_TREE_MISMATCH", at: ctx.now });
      else if (hold && !hold.releasedAt) ctx.tx.put(path, { ...hold, releasedAt: ctx.now });
      return { id: "filing", status: "FILING_SAVED" };
    });
  }

  async price(scope: Scope, request: WriteInput, input: PriceBody) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      if (!await ctx.tx.get(this.at(ctx.org, scope.id, "v2/spatial"))) throw block("SPATIAL_RECORD_REQUIRED");
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/price"), { id: "price", ...input });
      return { id: "price", status: "PRICE_INPUTS_SAVED" };
    });
  }

  async ocr(scope: Scope, image: { base64: string; mime: string }) {
    await this.core.read(scope, async () => undefined, ["OPERATOR", "REVIEWER"]);
    return { ...await ocrImage(this.core.config.ocr, image), sha256: sha256(Buffer.from(image.base64, "base64")) };
  }

  /** Only the confirmed values and a digest are kept; the picture never is. */
  async document(scope: Scope, request: WriteInput, input: { docType: typeof docTypes[number]; sha256: string; aadhaarMaskingConfirmed: true; ocrProvider: string; fields: DocFields; note?: string }) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      const people = await ctx.tx.list<Person>(this.at(ctx.org, scope.id, "persons"), { limit: 41 });
      const id = this.core.ids();
      ctx.tx.create(this.at(ctx.org, scope.id, "documents/" + id), { id, docType: input.docType, sha256Hash: input.sha256, aadhaarMaskingVerified: true,
        ocrProvider: input.ocrProvider, structuredFields: input.fields, ...(input.note ? { note: guardText(input.note) } : {}),
        discrepancyFlags: diffDocument(input.fields, people.length), uploadedByUid: ctx.member.uid, uploadedAtIST: istNow(ctx.now) });
      return { id, status: "DOCUMENT_RECORDED" };
    });
  }

  async releaseHold(scope: Scope, request: WriteInput, holdId: string) {
    return this.write(scope, request, ["CENTRAL_REVIEWER", "SAFETY_LEAD"], async ctx => {
      const path = this.at(ctx.org, scope.id, "holds/" + holdId);
      const hold = await ctx.tx.get<{ releasedAt?: string }>(path);
      if (!hold) throw hidden();
      if (hold.releasedAt) throw conflict("HOLD_ALREADY_RELEASED");
      ctx.tx.put(path, { ...hold, releasedAt: ctx.now, releasedBy: ctx.member.uid });
      return { id: holdId, status: "HOLD_RELEASED" };
    });
  }

  /** Coercion and duress alerts: central and safety staff only. */
  async safetyAlerts(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => ({ checkedAt: now,
      items: await reader.list<{ id: string; personId: string; at: string }>(this.at(scope.org, scope.id, "safetyAlerts"), { limit: 50 }) }), ["SAFETY_LEAD", "CENTRAL_REVIEWER"]);
  }

  // ---------- Sealed dossiers ----------
  async dossier(scope: Scope, request: WriteInput, type: PackType) {
    const view = await this.view(scope);
    const extra = await this.core.read(scope, async (_row, reader) => ({ state: await this.files.state(reader, scope.org, scope.id),
      attempts: await reader.list<{ id: string; personId: string; channel: string; outcome: string; scheduledAt: string }>(this.at(scope.org, scope.id, "attempts"), { limit: 200 }) }), staff);
    const { state } = extra;
    const token = new Map(state.people.map(person => [person.id, person.displayToken]));
    const shielded = new Set(state.people.filter(person => person.protected).map(person => person.id));
    const sure = new Map(view.heirs.map(heir => [heir.token, heir.assurance]));
    const heirs = state.people.map(person => ({ token: person.displayToken, status: person.protected ? "PROTECTED" : person.contactStatus, assurance: sure.get(person.displayToken) ?? "" }));
    const count = (status: string) => state.people.filter(person => person.contactStatus === status).length;
    const disputed = count("HEARD_DISPUTED") + count("OBJECTION_PENDING");
    const payload = {
      type, caseCode: digest([scope.org, scope.id]).slice(0, 12), readiness: state.result.state,
      // Reasons name heirs by token, never by an internal id.
      reasons: [...new Set(state.result.reasons.map(reason => reason.split(":").map(part => token.get(part) ?? part).join(":")))], heirs,
      outreach: extra.attempts.filter(row => !shielded.has(row.personId)).map(row => ({ token: token.get(row.personId) ?? "", channel: row.channel, outcome: row.outcome, at: row.scheduledAt })).slice(0, 80),
      ...(type === "VAO_POUTHI" ? { documents: view.documents, land: view.reconciliation } : {}),
      ...(type === "BANK_COLLATERAL" ? { documents: view.documents, land: view.reconciliation, price: view.result, guidanceSource: view.price?.guidanceSource ?? null } : {}),
      ...(type === "DLSA_APPEAL" ? { mediation: { eligible: view.gates.mediationEligible, reasons: view.gates.mediationBlockReasons }, postMutation: view.postMutation,
        appealNote: "Section 136(2) appeal to the Assistant Commissioner: the upgrade specification gives a 60-day window. LiRA does not count days; confirm the last date with DLSA." } : {}),
      ...(type === "ADVOCATE_EXCEPTION" ? { documents: view.documents, land: view.reconciliation, checklist: view.checklist, exceptions: view.exceptions } : {}),
      ...(type === "VAO_POUTHI" ? { checklist: view.checklist } : {}),
      limits: view.limits,
      disclaimer,
    };
    return this.core.write(scope, request, { roles: staff, case: scope.id }, async ctx => {
      const chainPath = this.at(ctx.org, scope.id, "v2/chain");
      const previous = await ctx.tx.get<{ hash: string }>(chainPath);
      const hash = sealOf(payload, previous?.hash ?? "");
      await this.translog.append(ctx.tx, ctx.org, "SEAL", await this.statements.caseHash(ctx.org, scope.id), canonical({ hash, type }), ctx.now);
      const sealedAtIST = istNow(ctx.now);
      ctx.tx.put("publicVerifications/" + hash, {
        sha256Hash: hash, caseCode: payload.caseCode, dossierType: type, readinessStatus: state.freezes.some(row => !row.liftedAt) ? "FROZEN" : disputed ? "DISPUTED" : state.result.state,
        heirCountTotal: heirs.length, heirCountConfirmed: count("HEARD_CONFIRMED"), heirCountDisputed: disputed, heirCountNotReached: count("NOT_REACHED_NOT_INFORMED"), heirCountVisited: view.heirs.filter(heir => heir.assurance === "VISIT_TWO_STAFF").length,
        hasCoercionShieldActive: shielded.size > 0, valuationHardBlocked: Boolean(type === "BANK_COLLATERAL" && view.result?.hardBlock), sealedAtIST,
        bsaPartACustodianRole: ctx.member.role, bsaPartBSystemNode: "lira-" + this.core.config.mode, disclaimer,
      });
      ctx.tx.put(chainPath, { id: "chain", hash, at: ctx.now });
      this.core.audit(ctx, "DOSSIER_SEALED", hash.slice(0, 32));
      return { id: hash.slice(0, 32), status: "DOSSIER_SEALED", version: ctx.record!.version,
        sealed: { payload, hash, prevHash: previous?.hash ?? "", certificate: certificate(hash, sealedAtIST, "LiRA desk (" + this.core.config.mode + ")") } };
    });
  }

  async verify(hash: string) {
    const record = await this.core.store.get<Record<string, unknown>>("publicVerifications/" + hash);
    if (!record) throw hidden();
    return record;
  }

  // ---------- Pre-emptive watchlist (no sign-in) ----------
  async watch(org: string, input: WatchBody) {
    const number = normalizeNumber("MOBILE", input.phone);
    if (!number) throw block("INVALID_NUMBER");
    const { preferredLanguage, relationshipClaimed, district, taluk, hobli, village, surveyNumber, hissaNumber } = input;
    const parcel = { district, taluk, hobli, village, surveyNumber, hissaNumber };
    const lookup = await this.keys.lookup(number);
    const hash = parcelHash(parcel);
    const id = digest([hash, lookup]).slice(0, 32);
    const cipher = await this.keys.seal(number);
    await this.core.store.transaction(async tx => {
      const now = this.core.clock();
      tx.put(orgPath(org) + "/watchlist/" + id, { id, parcelLookupHash: hash, ...parcel, cipher, phoneLast2: number.slice(-2), preferredLanguage, relationshipClaimed,
        dpdpConsentLoggedAt: now, lastHeartbeatAt: now, active: true });
    });
    // The same answer for a new and a repeat subscription, so it tells nothing about who else watches.
    return { ok: true };
  }

  // ---------- Post-mutation check ----------
  async officialOutcome(scope: Scope, request: WriteInput, input: { mrNumber: string; officialDatePrinted: string; officialHeirTokens: string[] }) {
    let sends: (() => Promise<void>)[] = [];
    const receipt = await this.core.write(scope, request, { roles: ["REVIEWER"], match: true, case: scope.id }, async ctx => {
      sends = [];
      const state = await this.files.state(ctx.tx, ctx.org, scope.id);
      if (!state.rules) throw block("RULES_REQUIRED");
      const listed = new Set(state.rules.contactList.map(item => item.personId));
      const omitted = state.people.filter(person => listed.has(person.id) && !input.officialHeirTokens.includes(person.displayToken));
      const id = this.core.ids();
      if (omitted.length) {
        await this.translog.append(ctx.tx, ctx.org, "OUTCOME_DIFF", await this.statements.caseHash(ctx.org, scope.id),
          canonical({ caseId: scope.id, id, missing: omitted.map(person => person.displayToken) }), ctx.now);
        sends = (await this.outreach.notifyAll(ctx.tx, ctx.org, scope.id, "OUTCOME_DIFF_KN", { officialDate: input.officialDatePrinted }, ctx.now)).sends;
      }
      ctx.tx.create(this.at(ctx.org, scope.id, "postMutation/" + id), { id, officialMrNumber: input.mrNumber, officialCertDatePrinted: input.officialDatePrinted,
        officialRtcHeirTokens: input.officialHeirTokens, omittedHeirTokens: omitted.map(person => person.displayToken),
        confirmedHeirTokens: state.people.filter(person => person.contactStatus === "HEARD_CONFIRMED").map(person => person.displayToken),
        ...(omitted.length ? { alertBroadcastedAtIST: istNow(ctx.now) } : {}) });
      return { id, status: omitted.length ? "HEIRS_OMITTED" : "HEIRS_MATCH", version: this.bump(ctx, scope.id, "OFFICIAL_OUTCOME_CHECKED", id) };
    });
    for (const send of sends) await send();
    return receipt;
  }

  // ---------- Money: a record of what people report. LiRA moves nothing. ----------
  async money(scope: Scope) {
    return this.core.read(scope, async (_row, reader) => {
      const of = (name: string) => reader.list<{ id: string; status?: string; stage?: string }>(orgPath(scope.org) + "/" + name, { filters: [["caseId", "==", scope.id]], limit: 60 });
      const fund = await reader.list<{ amountInr: number }>(orgPath(scope.org) + "/neutralFund", { limit: 500 });
      return { payments: await of("paymentLedger"), payouts: await of("operatorPayouts"),
        neutralFundBalanceInr: +fund.reduce((total, row) => total + row.amountInr, 0).toFixed(2), retainerRequired: this.core.config.requireRetainer };
    }, staff);
  }

  async upiIntent(scope: Scope, request: WriteInput, input: { tier: Tier; stage: "RETAINER" | "DELIVERY_BALANCE" }) {
    const vpa = this.core.config.upi?.vpa ?? (this.core.config.mode === "EMULATOR" ? "practice@upi" : "");
    if (!vpa) throw block("UPI_NOT_CONFIGURED");
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      const amount: number = input.stage === "RETAINER" ? tiers[input.tier].retainer : tiers[input.tier].balance;
      if (!amount) throw block("NOTHING_TO_PAY_AT_THIS_STAGE");
      const id = this.core.ids();
      ctx.tx.create(orgPath(ctx.org) + "/paymentLedger/" + id, { id, caseId: scope.id, pricingTier: input.tier, stage: input.stage, amountInr: amount, status: "PENDING",
        upiDeepLink: upiLink(vpa, this.core.config.upi?.payee ?? "LiRA Land Desk", id.slice(0, 20), amount), neutralFundAllocationInr: neutralShare(amount) });
      return { id, status: "UPI_INTENT_CREATED" };
    });
  }

  /** One person reports the bank reference; a different person confirms it. A typed reference alone proves nothing. */
  async confirmPayment(scope: Scope, request: WriteInput, input: { txId: string; utr: string }) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER", "ADMIN"], async ctx => {
      const path = orgPath(ctx.org) + "/paymentLedger/" + input.txId;
      const row = await ctx.tx.get<{ caseId: string; status: string; utrReference?: string; reportedBy?: string; neutralFundAllocationInr: number }>(path);
      if (!row || row.caseId !== scope.id) throw hidden();
      if (row.status !== "PENDING") throw conflict("PAYMENT_ALREADY_SETTLED");
      if (!row.reportedBy) {
        ctx.tx.put(path, { ...row, utrReference: input.utr, reportedBy: ctx.member.uid });
        return { id: input.txId, status: "PAYMENT_REPORTED" };
      }
      if (row.reportedBy === ctx.member.uid) throw block("SECOND_PERSON_REQUIRED");
      if (row.utrReference !== input.utr) throw conflict("UTR_MISMATCH");
      ctx.tx.put(path, { ...row, status: "VERIFIED", verifiedAtIST: istNow(ctx.now) });
      ctx.tx.create(orgPath(ctx.org) + "/neutralFund/" + input.txId, { id: input.txId, caseId: scope.id, amountInr: row.neutralFundAllocationInr, at: ctx.now });
      return { id: input.txId, status: "PAYMENT_VERIFIED" };
    });
  }

  /** Outreach never waits for money unless the host switches the retainer rule on; safety staff can always override. */
  async assertOutreachAllowed(scope: Scope) {
    if (!this.core.config.requireRetainer) return;
    const { payments } = await this.money(scope);
    if (!payments.some(row => row.status === "VERIFIED" && row.stage === "RETAINER") && !await this.core.store.get(this.at(scope.org, scope.id, "v2/neutralOverride"))) throw block("RETAINER_REQUIRED");
  }

  async neutralOverride(scope: Scope, request: WriteInput) {
    return this.write(scope, request, ["SAFETY_LEAD", "DLSA_PARTNER"], async ctx => {
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/neutralOverride"), { id: "neutralOverride", at: ctx.now, by: ctx.member.uid });
      return { id: "neutralOverride", status: "NEUTRAL_FUND_OVERRIDE" };
    });
  }

  /** The operator is paid for the audit whatever it finds; one file in ten waits for a central call-back before the bonus. */
  async creditStipend(org: string, caseId: string, operatorUid: string) {
    await this.core.store.transaction(async tx => {
      const id = caseId + "-" + operatorUid;
      if (await tx.get(orgPath(org) + "/operatorPayouts/" + id)) return;
      const sampled = parseInt(digest(["audit-sample", caseId]).slice(0, 8), 16) % 10 === 0;
      tx.create(orgPath(org) + "/operatorPayouts/" + id, { id, caseId, operatorUid, baseVerificationStipendInr: operatorPay.baseInr, qualityBonusInr: 0,
        whistleblowerRewardInr: 0, auditStatus: sampled ? "RANDOM_CALLBACK_SELECTED" : "PENDING_AUDIT", updatedAtIST: istNow(this.core.clock()) });
    });
  }

  async auditPayout(scope: Scope, request: WriteInput, payoutId: string, outcome: "CLEARED" | "FROZEN_FRAUD_INVESTIGATION") {
    return this.write(scope, request, ["CENTRAL_REVIEWER"], async ctx => {
      const path = orgPath(ctx.org) + "/operatorPayouts/" + payoutId;
      const row = await ctx.tx.get<{ caseId: string; operatorUid: string; auditStatus: string; fraudReport?: boolean }>(path);
      if (!row || row.caseId !== scope.id) throw hidden();
      if (row.operatorUid === ctx.member.uid) throw block("SECOND_PERSON_REQUIRED");
      if (row.auditStatus === "CLEARED") throw conflict("ALREADY_AUDITED");
      ctx.tx.put(path, { ...row, auditStatus: outcome, qualityBonusInr: outcome === "CLEARED" ? operatorPay.qualityBonusInr : 0,
        ...(row.fraudReport && outcome === "CLEARED" ? { whistleblowerRewardInr: operatorPay.whistleblowerInr } : {}), updatedAtIST: istNow(ctx.now) });
      return { id: payoutId, status: "PAYOUT_AUDITED" };
    });
  }

  async flagFraud(scope: Scope, request: WriteInput) {
    return this.write(scope, request, ["OPERATOR"], async ctx => {
      const path = this.at(ctx.org, scope.id, "holds/fraud");
      if (await ctx.tx.get(path)) throw conflict("ALREADY_FLAGGED");
      const id = scope.id + "-" + ctx.member.uid;
      const payout = await ctx.tx.get<object>(orgPath(ctx.org) + "/operatorPayouts/" + id);
      ctx.tx.create(path, { id: "fraud", code: "FRAUD_REPORTED", at: ctx.now });
      ctx.tx.put(orgPath(ctx.org) + "/operatorPayouts/" + id, { id, caseId: scope.id, operatorUid: ctx.member.uid, baseVerificationStipendInr: operatorPay.baseInr, qualityBonusInr: 0,
        whistleblowerRewardInr: 0, auditStatus: "PENDING_AUDIT", ...payout, fraudReport: true, updatedAtIST: istNow(ctx.now) });
      return { id: "fraud", status: "FRAUD_REPORTED" };
    });
  }

  /** Lyzr SuperFlow calls back here. Its decision is recorded; the file is still submitted only by a signed-in reviewer. */
  async superflow(org: string, caseId: string, decision: "APPROVED" | "REJECTED" | "FRAUD_HOLD", executionId: string) {
    await this.core.store.transaction(async tx => {
      const record = await tx.get<CaseRecord>(casePath(org, caseId));
      if (!record) throw new LiRAError(404, "NOT_FOUND");
      const held = await tx.get(this.at(org, caseId, "holds/superflow"));
      const now = this.core.clock();
      tx.put(this.at(org, caseId, "v2/superflow"), { id: "superflow", decision, executionId, at: now });
      if (decision !== "APPROVED" && !held) tx.create(this.at(org, caseId, "holds/superflow"), { id: "superflow", code: decision === "FRAUD_HOLD" ? "FRAUD_HOLD" : "SUPERFLOW_REJECTED", at: now });
      tx.put(casePath(org, caseId), { ...record, version: record.version + 1, updatedAt: now });
    });
    return { ok: true };
  }

  async superflowTrigger(scope: Scope) {
    const flow = this.core.config.superflow;
    if (!flow) return;
    const view = await this.view(scope);
    const state = await this.core.read(scope, async (_row, reader) => this.files.state(reader, scope.org, scope.id), staff);
    // Tokens and codes only.
    await fetch(flow.url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000), headers: { "content-type": "application/json", "x-webhook-secret": flow.secret },
      body: JSON.stringify({ caseId: scope.id, org: scope.org, readinessState: state.result.state, reasons: state.result.reasons,
        heirSummary: state.people.filter(person => !person.protected).map(person => ({ token: person.displayToken, status: person.contactStatus })), gates: view.gates }) })
      .catch(() => console.error("Lyzr SuperFlow could not be reached"));
  }
}
