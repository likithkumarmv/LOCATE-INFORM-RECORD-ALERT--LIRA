import { randomBytes } from "node:crypto";
import { block, conflict, hidden, LiRAError } from "../../packages/contracts/errors.js";
import type { CaseRecord, Person, Role } from "../../packages/contracts/model.js";
import { unreached } from "../../packages/domain/invariants.js";
import { normalizeNumber } from "../../packages/domain/numberProvenance.js";
import type { ContactKeys, TelephonyPort } from "../../packages/domain/ports.js";
import { canonical } from "../../packages/domain/statements.js";
import { diffDocument, type DocFields, type docTypes } from "../../packages/domain/v2/documents.js";
import { buildTwin } from "../../packages/domain/v2/digitalTwin.js";
import { evidenceBinding } from "./evidenceBinding.js";
import { evidenceFingerprint, evidenceImpact, type EvidenceNode } from "../../packages/domain/v2/evidenceDependencies.js";
import { syncFamily } from "./adapters/graph.js";
import { saleEvidence, type Sale } from "../../packages/domain/v2/sales.js";
import { capFigures, disputeNext, partitionCheck, type DisputeStep, type Part } from "../../packages/domain/v2/paperwork.js";
import { digipin } from "../../packages/domain/v2/digipin.js";
import { jurisdiction, stateWorkflow, type StateCode } from "../../packages/domain/v2/states.js";
import { legalGates } from "../../packages/domain/v2/gates.js";
import { assurance, checklist, daysSince, nextSteps, exceptions, limits, priceWarnings, transferCost, treeMismatch, type Filing } from "../../packages/domain/v2/filing.js";
import { priceReadiness, reconcile, type HeirConsensus, type PriceInput, type SpatialInput } from "../../packages/domain/v2/land.js";
import { neutralShare, operatorPay, tiers, upiLink, type Tier } from "../../packages/domain/v2/money.js";
import { certificate, disclaimer, istNow, parcelKey as parcelHash, sealOf, sha256, type Parcel } from "../../packages/domain/v2/seal.js";
import { sniff } from "../../packages/evidence/importer.js";
import { clean } from "./field.js";
import { guardText, ocrImage } from "./adapters/ocr.js";
import { casePath, Core, orgPath, type Context, type Scope, type WriteInput } from "./core.js";
import { digest } from "./integrity.js";
import type { Files } from "./files.js";
import type { Outreach } from "./outreach.js";
import type { Statements } from "./statements.js";
import type { TransLog } from "./translog.js";
import type { Reader } from "../../packages/firebase/store.js";
import { collectiveCandidates } from "../../packages/domain/v2/collective.js";
import { impactEvidence, manualComparison, returnReasonAnalysis } from "../../packages/domain/v2/strategy.js";
import { cultivationHistory, independentBenchmark, prioritizeInterventions, requirementConflicts, valuationRange } from "../../packages/domain/v2/founder.js";

export interface Profile {
  landRegistryType: SpatialInput["registry"]; ulpin?: string; fruitsFarmerId?: string; agricultural: boolean;
  state?: StateCode; scheduledTribe?: boolean;
  forgerySuspected: boolean; notarisedRelinquishment: boolean; willShareOverOneThird: boolean; deceasedUnmutated: boolean;
}
export interface SpatialBody extends Omit<SpatialInput, "registry"> {
  soilClass: "DRY" | "WET" | "GARDEN"; irrigation: PriceInput["irrigation"]; roadAccess: PriceInput["roadAccess"]; ptclGrantFlag: boolean;
  col11EncumbranceInr: number; col12CultivatorMismatch: boolean; dishaankGpsPin?: { lat: number; lng: number; accuracyMeters: number }; parcel?: Parcel;
}
export interface PriceBody { guidancePerAcreInr: number; guidanceSource: string; sales: Sale[]; approvedBy?: string; salesReviewedBy?: string; capInr?: number }
interface DisputeEntry { id: string; step: DisputeStep; date: string; note: string; nextDate?: string }
export interface WatchBody extends Parcel { phone: string; preferredLanguage: "kn" | "en" | "ta" | "te" | "mr"; relationshipClaimed: string; consent: true }
/** A hold ends only when someone releases it: a claim nobody looked at must not disappear by waiting. */
const open = (hold: { releasedAt?: string }) => !hold.releasedAt;
/** Anything that lifts a block is a central reviewer's act, never the desk's. */
const onlyCentral = (ctx: Context, lifting: boolean) => { if (lifting && ctx.member.role !== "CENTRAL_REVIEWER") throw block("ONLY_CENTRAL_CAN_UNBLOCK"); };
const liftable = ["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum", "boundaryDispute"] as const;
const permissions = ["ptclPermission", "minorCourtOrder"] as const;
const hoursAfter = (now: string, hours: number) => new Date(Date.parse(now) + hours * 3_600_000).toISOString();

export const packTypes = ["VAO_POUTHI", "BANK_COLLATERAL", "DLSA_APPEAL", "POSTAL", "ADVOCATE_EXCEPTION"] as const;
export type PackType = typeof packTypes[number];

const defaults: Profile = { landRegistryType: "BHOOMI_RTC", agricultural: true, forgerySuspected: false, notarisedRelinquishment: false, willShareOverOneThird: false, deceasedUnmutated: false };
type StateReview = { code: string; sourceIds: string[]; at: string; binding: string; state: StateCode; reviewer: string };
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
    return this.core.read(scope, (row, reader, now) => this.viewIn(scope, row, reader, now), staff);
  }

  private async organizationCases(reader: Reader, org: string) {
    const cases: CaseRecord[] = [];
    let after: readonly [string, string] | undefined;
    for (;;) {
      const page = await reader.list<CaseRecord>(orgPath(org) + "/cases", { limit: 500, ...(after ? { after } : {}) });
      cases.push(...page);
      if (page.length < 500) return { cases, truncated: false };
      if (cases.length >= 20_000) return { cases, truncated: true };
      const last = page.at(-1)!.id;
      after = [last, last];
    }
  }

  /** Central review of source links across cases in one organization. Candidate links never change a case outcome. */
  async collective(scope: Scope) {
    return this.core.read(scope, async (_row, reader) => {
      const { cases, truncated } = await this.organizationCases(reader, scope.org);
      const inputs = cases.flatMap(row => {
        const parcel = row.material.input.parcel;
        if (!parcel) return [];
        return row.material.sources.filter(source => source.kind === "SKETCH" || source.kind === "RTC").map(source => ({
          caseId: row.id, district: parcel.district, taluk: parcel.taluk, village: parcel.village, parentSurvey: parcel.surveyNumber, subdivision: parcel.hissaNumber,
          sourceKind: source.kind, issuer: source.issuer, reference: source.reference, version: source.version,
          discrepancy: source.kind === "SKETCH" ? "SURVEY_SOURCE_REVIEW" : "RECORD_SOURCE_REVIEW",
          reviewed: source.assurance === "AUTHORIZED_VERIFIED_SOURCE",
        }));
      });
      const candidates = await Promise.all(collectiveCandidates(inputs).map(async candidate => {
        const id = digest(candidate.source);
        const review = await reader.get<{ decision: string; caseDigest: string; reviewedAt: string }>(orgPath(scope.org) + "/sharedSourceReviews/" + id);
        return { ...candidate, id, review: review ? { decision: review.decision, reviewedAt: review.reviewedAt,
          status: review.caseDigest === digest(candidate.caseIds) ? "CURRENT" : "STALE" } : null };
      }));
      const savedReviews = await reader.list<{ id: string; caseIds: string[]; decision: string; reviewedAt: string; caseDigest: string }>(
        orgPath(scope.org) + "/sharedSourceReviews", { limit: 20_000 });
      const staleReviews = savedReviews.filter(review => !candidates.some(candidate => candidate.id === review.id && candidate.review?.status === "CURRENT"))
        .map(review => ({ id: review.id, decision: review.decision, reviewedAt: review.reviewedAt, caseIds: review.caseIds,
          action: "Recheck each affected case and the shared source before using this decision" }));
      const reports = await reader.list<{ provenance: string; repeatVisitsBefore: number; repeatVisitsAfter: number; staffMinutesBefore: number; staffMinutesAfter: number;
        householdCostBeforeInr: number; householdCostAfterInr: number; householdTravelMinutesBefore?: number; householdTravelMinutesAfter?: number;
        id: string; reviewer: string; independentlyVerified?: boolean; verifiedBy?: string }>(orgPath(scope.org) + "/impactReports", { limit: 20_000 });
      const returns = await reader.list<{ code: string; caseId: string; office?: string; requirement?: string; provenance: "OBSERVED" | "SYNTHETIC" }>(orgPath(scope.org) + "/officeReturns", { limit: 20_000 });
      const observed = reports.filter(report => report.provenance === "OBSERVED");
      const stageCounts = Object.fromEntries([...new Set(cases.map(row => row.stage))].sort().map(stage => [stage, cases.filter(row => row.stage === stage).length]));
      return { examinedCases: cases.length, truncated, candidates, staleReviews,
        currentImpact: reports.find(report => report.id === scope.id) ?? null,
        priorities: prioritizeInterventions(candidates.map(candidate => ({ id: candidate.id, label: candidate.source.reference,
          verified: candidate.review?.status === "CURRENT" && candidate.review.decision === "SHARED_SOURCE_CONFIRMED", minutes: 60,
          cases: candidate.caseIds.map(id => ({ id, remaining: ["CASE_EVIDENCE_REVIEW_REQUIRED"] })) })).concat([...new Set(returns.map(row => row.code))].map(code => ({ id: code, label: "Clarify " + code,
          verified: false, minutes: 60, cases: [...new Set(returns.filter(row => row.code === code).map(row => row.caseId))].map(id => ({ id, remaining: ["CASE_EVIDENCE_REVIEW_REQUIRED"] })) })))),
        requirementConflicts: requirementConflicts(returns.filter(row => row.provenance === "OBSERVED" && row.office && row.requirement).map(row => ({ code: row.code, office: row.office!, requirement: row.requirement! }))),
        independentBenchmark: independentBenchmark(reports.map(row => ({ ...row, provenance: row.provenance as "OBSERVED" | "SYNTHETIC", evidenceReference: (row as typeof row & { evidenceReference?: string }).evidenceReference }))),
        returnReasons: returnReasonAnalysis(returns), measuredImpact: impactEvidence(reports as Parameters<typeof impactEvidence>[0]),
        manualComparison: manualComparison(reports as Parameters<typeof manualComparison>[0]),
        impact: { sourceGroupsForReview: candidates.length, caseLinksForReview: candidates.reduce((sum, group) => sum + group.count, 0),
          stageCounts, observedReports: observed.length, syntheticReports: reports.length - observed.length,
          visitsSaved: observed.length ? observed.reduce((sum, row) => sum + row.repeatVisitsBefore - row.repeatVisitsAfter, 0) : null,
          staffMinutesSaved: observed.length ? observed.reduce((sum, row) => sum + row.staffMinutesBefore - row.staffMinutesAfter, 0) : null,
          householdCostsAvoidedInr: observed.length ? observed.reduce((sum, row) => sum + row.householdCostBeforeInr - row.householdCostAfterInr, 0) : null },
        disclaimer: "A matching source identifier is a review candidate, never a shared error or a case decision." };
    }, ["CENTRAL_REVIEWER"]);
  }

  async recordImpact(scope: Scope, request: WriteInput, input: { provenance: "OBSERVED" | "SYNTHETIC"; repeatVisitsBefore: number; repeatVisitsAfter: number;
    staffMinutesBefore: number; staffMinutesAfter: number; householdCostBeforeInr: number; householdCostAfterInr: number;
    householdTravelMinutesBefore?: number; householdTravelMinutesAfter?: number; note: string }) {
    return this.write(scope, request, ["CENTRAL_REVIEWER"], async ctx => {
      ctx.tx.put(orgPath(ctx.org) + "/impactReports/" + scope.id, { id: scope.id, caseId: scope.id, ...input, recordedAt: ctx.now, reviewer: ctx.member.uid });
      return { id: scope.id, status: "IMPACT_MEASUREMENT_RECORDED" };
    });
  }

  async verifyImpact(scope: Scope, request: WriteInput, input: { evidenceReference: string }) {
    return this.write(scope, request, ["CENTRAL_REVIEWER"], async ctx => {
      const path = orgPath(ctx.org) + "/impactReports/" + scope.id;
      const report = await ctx.tx.get<{ reviewer: string; provenance: string; independentlyVerified?: boolean }>(path);
      if (!report || report.provenance !== "OBSERVED") throw block("OBSERVED_IMPACT_REQUIRED");
      if (report.reviewer === ctx.member.uid) throw block("SECOND_REVIEWER_REQUIRED");
      ctx.tx.put(path, { ...report, independentlyVerified: true, verifiedBy: ctx.member.uid, verifiedAt: ctx.now, evidenceReference: input.evidenceReference });
      return { id: scope.id, status: "IMPACT_SECOND_REVIEW_RECORDED" };
    });
  }

  async recordOfficeReturn(scope: Scope, request: WriteInput, input: { code: string; provenance: "OBSERVED" | "SYNTHETIC"; note: string; office?: string; requirement?: string }) {
    return this.write(scope, request, ["CENTRAL_REVIEWER"], async ctx => {
      const id = this.core.ids();
      ctx.tx.create(orgPath(ctx.org) + "/officeReturns/" + id, { id, caseId: scope.id, ...input, recordedAt: ctx.now, reviewer: ctx.member.uid });
      return { id, status: "OFFICE_RETURN_RECORDED" };
    });
  }

  async recordCultivation(scope: Scope, request: WriteInput, input: { asOf: string; description: string; source: string }) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      const id = this.core.ids();
      ctx.tx.create(this.at(ctx.org, scope.id, "cultivation/" + id), { id, ...input, reportedBy: ctx.member.uid, recordedAt: ctx.now });
      return { id, status: "CULTIVATION_ACCOUNT_RECORDED" };
    });
  }

  async reviewCollective(scope: Scope, request: WriteInput, input: { candidateId: string; decision: "SHARED_SOURCE_CONFIRMED" | "FALSE_MATCH"; note: string }) {
    return this.write(scope, request, ["CENTRAL_REVIEWER"], async ctx => {
      const { cases, truncated } = await this.organizationCases(ctx.tx, ctx.org);
      if (truncated) throw block("COLLECTIVE_SCAN_INCOMPLETE");
      const inputs = cases.flatMap(row => {
        const parcel = row.material.input.parcel;
        return parcel ? row.material.sources.filter(source => ["SKETCH", "RTC"].includes(source.kind)).map(source => ({
          caseId: row.id, district: parcel.district, taluk: parcel.taluk, village: parcel.village, parentSurvey: parcel.surveyNumber, subdivision: parcel.hissaNumber,
          sourceKind: source.kind, issuer: source.issuer, reference: source.reference, version: source.version,
          discrepancy: source.kind === "SKETCH" ? "SURVEY_SOURCE_REVIEW" : "RECORD_SOURCE_REVIEW",
          reviewed: source.assurance === "AUTHORIZED_VERIFIED_SOURCE",
        })) : [];
      });
      const candidate = collectiveCandidates(inputs).find(item => digest(item.source) === input.candidateId);
      if (!candidate || !candidate.caseIds.includes(scope.id)) throw block("COLLECTIVE_CANDIDATE_CHANGED");
      ctx.tx.put(orgPath(ctx.org) + "/sharedSourceReviews/" + input.candidateId, {
        id: input.candidateId, caseDigest: digest(candidate.caseIds), decision: input.decision, note: input.note,
        reviewedAt: ctx.now, reviewer: ctx.member.uid, caseIds: candidate.caseIds,
        caseEvidence: candidate.caseIds.map(id => {
          const row = cases.find(item => item.id === id)!;
          return { id, digest: digest({ parcel: row.material.input.parcel, sources: row.material.sources }) };
        }),
      });
      return { id: input.candidateId, status: "COLLECTIVE_REVIEW_RECORDED" };
    });
  }

  async recordClosure(scope: Scope, request: WriteInput) {
    return this.write(scope, request, ["CENTRAL_REVIEWER"], async ctx => {
      const view = await this.viewIn(scope, ctx.record!, ctx.tx, ctx.now);
      if (view.digitalTwin.closure.status !== "READY_FOR_HUMAN_CLOSURE" || !view.complete) throw block("CASE_CLOSURE_EVIDENCE_INCOMPLETE");
      const id = this.core.ids();
      ctx.tx.create(this.at(ctx.org, scope.id, "closureHistory/" + id), {
        id, at: ctx.now, actor: ctx.member.uid, caseVersion: ctx.record!.version,
        evidenceDigest: digest(view.evidenceLoop.nodes), officialReference: view.postMutation[0]?.id ?? null,
        status: "REVIEWED_CLOSURE_SNAPSHOT",
      });
      return { id, status: "CLOSURE_REVIEW_RECORDED" };
    });
  }

  async recordEvidence(scope: Scope, request: WriteInput) {
    return this.core.write(scope, request, { roles: staff, match: true, case: scope.id }, async ctx => {
      const view = await this.viewIn(scope, ctx.record!, ctx.tx, ctx.now);
      const id = this.core.ids();
      const baseline = { id, version: ctx.record!.version, at: ctx.now, nodes: view.evidenceLoop.nodes };
      ctx.tx.create(this.at(ctx.org, scope.id, "evidenceHistory/" + id), baseline);
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/evidenceBaseline"), baseline);
      this.core.audit(ctx, "EVIDENCE_BASELINE_RECORDED", id);
      return { id, status: "EVIDENCE_BASELINE_RECORDED", version: ctx.record!.version };
    });
  }

  /** Reads the complete view from the caller's transaction, for consistent packets and guest views. */
  async viewIn(scope: Scope, row: CaseRecord, reader: Reader, now: string) {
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
      if (profile.state && profile.state !== "KA") profile.landRegistryType = "STATE_ROR";
      const listed = new Set(state.rules?.contactList.map(item => item.personId) ?? []);
      const notReached = state.people.some(person => listed.has(person.id) && unreached(person));
      const gates = legalGates({ ...family?.answers, ...profile, hasMinorHeir: state.people.some(person => person.minor),
        anyHeirNotReached: notReached, anyHeirProtected: state.people.some(person => person.protected) });
      const disputed = state.people.some(person => person.contactStatus === "HEARD_DISPUTED" || person.contactStatus === "OBJECTION_PENDING")
        || state.freezes.some(freeze => !freeze.liftedAt) || holds.some(open);
      const heirsStatus: HeirConsensus = disputed ? "DISPUTED" : !state.rules || notReached ? "UNREACHED" : profile.deceasedUnmutated ? "DECEASED_UNMUTATED" : "ALL_CONFIRMED";
      const reconciliation = spatial ? reconcile({ ...spatial, registry: profile.landRegistryType }) : null;
      const [filingRow, visits] = await Promise.all([reader.get<Filing>(this.at(scope.org, scope.id, "v2/filing")),
        reader.list<{ id: string; personId: string; confirmedBy?: string }>(this.at(scope.org, scope.id, "visitChecks"), { limit: 100 })]);
      const filing: Filing = filingRow ?? {};
      // What the record itself says counts, whatever the land form was left saying.
      const granted = (documents as unknown as { discrepancyFlags?: { code: string }[] }[]).some(doc => doc.discrepancyFlags?.some(flag => flag.code === "GRANT_LAND"));
      const faults = exceptions(filing, { ...spatial, ptclGrantFlag: Boolean(spatial?.ptclGrantFlag) || granted, forged: profile.forgerySuspected, minor: state.people.some(person => person.minor), village: profile.landRegistryType === "ESWATHU_GP",
        district: row.material.input.parcel?.district ?? spatial?.parcel?.district, karnataka: !profile.state || profile.state === "KA", ...(reconciliation ? { legalGuntas: reconciliation.legalGrossAcres * 40 } : {}) });
      const visited = new Set(visits.filter(visit => visit.confirmedBy).map(visit => visit.personId));
      const heirs = state.people.filter(person => !person.protected).map(person => ({ token: person.displayToken, assurance: assurance(person.contactStatus, visited.has(person.id)) }));
      // A recorded title defect blocks every figure, whatever the heirs have said.
      const spoiled = faults.some(fault => fault.blocks);
      // No figure until a second person has read the same guidance value.
      const evidence = price && spatial ? saleEvidence(price.sales ?? [], price.guidancePerAcreInr, now, { village: row.material.input.parcel?.village ?? spatial.parcel?.village, landClass: spatial.soilClass }) : null;
      const calculated = spatial && price?.approvedBy && !reconciliation?.invalidKharab ? priceReadiness({ ...spatial, landClass: spatial.soilClass, ...price, localCompRatio: evidence!.ratio, nComps: evidence!.count, heirsStatus, ptclFlag: spatial.ptclGrantFlag || granted,
        existingEncumbranceInr: spatial.col11EncumbranceInr, eswathuForm11B: spatial.eswathuForm === "FORM_11B", titleDefect: spoiled }) : null;
      // Require the same minimum sample size as the original comparable-sales valuation.
      const valuationAbstention = reconciliation?.invalidKharab ? "INVALID_KHARAB_AREA" : calculated && !calculated.hardBlock && (evidence?.count ?? 0) < 5
        ? evidence?.scattered ? "SCATTERED_COMPARABLES" : evidence?.count ? "THIN_COMPARABLES" : "NO_COMPARABLES"
        : calculated && !calculated.hardBlock && !price?.salesReviewedBy ? "SALES_REVIEW_REQUIRED" : null;
      const result = valuationAbstention ? null : calculated;
      // Bank routes, stamp duty and survey-office names written for Karnataka must not be shown for another state.
      const karnataka = !profile.state || profile.state === "KA";
      const lowered = result ? capFigures(result, price?.capInr, spatial!.col11EncumbranceInr) : null;
      if (reconciliation && !karnataka && reconciliation.recommendedSurveyRoute !== "NONE") Object.assign(reconciliation, { recommendedSurveyRoute: "SURVEY_OFFICE_CHECK" });
      const figures = lowered && !karnataka && !lowered.hardBlock ? { ...lowered, lenderVerdict: "Ask the bank what it needs under this state's rules.",
        creditRailRecommendations: ["Ask about collateral-free KCC up to Rs 2 lakh first.", "For a larger loan the bank's advocate and appraiser must check this state's records."] } : lowered;
      // Heirs heard is not clear title: no loan view until the encumbrance, CERSAI and court searches are all recorded.
      const searched = (filing.ecYears ?? 0) >= 30 && Boolean(filing.cersaiSearch) && Boolean(filing.courtSearch);
      const shownFigures = figures ? { ...figures, ...(figures.hardBlock ? { guidanceFloorInr: null } : {}),
        // These model outputs are not calibrated to real valuations or lending decisions.
        confidenceScore: null, confidenceBand: "LOW" as const, bankableLtv: null, safeLoanCeilingInr: null,
        lenderVerdict: figures.hardBlock ? figures.lenderVerdict : !searched
          ? "Ask the bank after checking the encumbrance certificate, CERSAI and court records."
          : "Ask the bank and a qualified valuer to assess this land." } : null;
      const [partitionRow, disputeLog, statements] = await Promise.all([reader.get<{ parts: Part[] }>(this.at(scope.org, scope.id, "v2/partition")),
        reader.list<DisputeEntry>(this.at(scope.org, scope.id, "disputeLog"), { limit: 60 }), Promise.resolve(state.statements)]);
      const living = state.people.map(person => ({ token: person.displayToken, alive: person.alive.state === "ALIVE", minor: person.minor }));
      const land = reconciliation ? Math.max(0, reconciliation.legalGrossAcres - reconciliation.kharabBAcres) * 40 : 0;
      const entries = [...disputeLog].sort((a, b) => a.date.localeCompare(b.date));
      const objected = statements.filter(row => row.answers.some(answer => ["MISSING_PERSON", "WRONG", "DISPUTE"].includes(answer.value))).map(row => row.createdAt.slice(0, 10));
      const openedAt = [...objected, ...entries.map(row => row.date)].sort()[0];
      const dispute = openedAt || disputed ? { log: entries, openedAt: openedAt ?? null, days: daysSince(openedAt, now),
        next: disputeNext(entries.at(-1)?.step, { boundary: Boolean(filing.boundaryDispute), mediation: gates.mediationEligible }) } : null;
      const loan = row.material.input.loanAmountPaise;
      const digitalTwin = buildTwin({ synthetic: this.core.config.mode === "EMULATOR" || this.core.config.mode === "HOSTED_FIXTURE",
        parcel: row.material.input.parcel ?? spatial?.parcel, people: state.people,
        sources: row.material.sources, documents: documents as { id: string; docType?: string; discrepancyFlags?: { code: string; severity: string }[] }[],
        reconciliation, spatial, filing, evidence, valuationAbstention, result: shownFigures,
        agricultural: profile.agricultural, requestedLoanInr: loan ? Number(loan) / 100 : null, bankReply: filing.bankReply,
        updatedRecordChecked: Boolean(mutation.length), officialOutcome: mutation.length ? "Post-mutation check recorded" : null,
        officialReference: (mutation[0] as { officialMrNumber?: string } | undefined)?.officialMrNumber ?? null });
      const node = (id: string, kind: EvidenceNode["kind"], value: unknown): EvidenceNode => ({ id, kind, label: id, fingerprint: evidenceFingerprint(value) });
      const nodes = [node("parcel", "PARCEL", spatial ?? null), node("family", "FAMILY", state.people.map(person => ({ token: person.displayToken, relation: person.relationToDeceased, alive: person.alive.state, minor: person.minor }))),
        node("documents", "DOCUMENT", documents), node("filing", "FILING", filing), node("sources", "DOCUMENT", row.material.sources), node("price", "VALUATION", price ?? null),
        node("official-outcome", "DOCUMENT", mutation)];
      const dependencies = nodes.flatMap(input => ["RESOLUTION_PLAN", "CASE_PACKET", "SIMULATION"].map(conclusionId => ({ evidenceId: input.id, conclusionId, reason: "case evidence dependency" })));
      const baseline = await reader.get<{ nodes: EvidenceNode[]; at: string }>(this.at(scope.org, scope.id, "v2/evidenceBaseline"));
      const history = await reader.list<{ id: string; version: number; at: string }>(this.at(scope.org, scope.id, "evidenceHistory"), { limit: 100 });
      const evidenceLoop = { nodes, dependencies, baselineAt: baseline?.at ?? null, history: history.map(item => ({ id: item.id, version: item.version, at: item.at })),
        impact: baseline ? evidenceImpact(baseline.nodes, nodes, dependencies) : null, requiresBaseline: !baseline };
      const closureHistory = await reader.list<{ id: string; at: string; evidenceDigest: string; officialReference: string }>(this.at(scope.org, scope.id, "closureHistory"), { limit: 50 });
      const latestClosure = [...closureHistory].sort((a, b) => b.at.localeCompare(a.at))[0];
      const closureReview = latestClosure ? { id: latestClosure.id, at: latestClosure.at,
        status: latestClosure.evidenceDigest === digest(nodes) && digitalTwin.closure.status === "READY_FOR_HUMAN_CLOSURE" && state.result.state === "COMPLETE" ? "CURRENT" : "STALE" } : null;
      const sourceReviews = await reader.list<{ id: string; decision: string; caseEvidence?: { id: string; digest: string }[] }>(
        orgPath(scope.org) + "/sharedSourceReviews", { filters: [["caseIds", "array-contains", scope.id]], limit: 100 });
      const collectiveCaseAlerts = sourceReviews.map(review => ({
        reviewId: review.id, decision: review.decision,
        status: review.caseEvidence?.find(item => item.id === scope.id)?.digest === digest({ parcel: row.material.input.parcel, sources: row.material.sources }) ? "CURRENT" : "RECHECK_SOURCE",
      }));
      const cultivation = await reader.list<{ reportedBy: string; asOf: string; description: string; source: string }>(this.at(scope.org, scope.id, "cultivation"), { limit: 100 });
      const workflow = stateWorkflow(profile.state ?? "KA", row.material.input.goal);
      const reviews = await reader.list<StateReview>(this.at(scope.org, scope.id, "stateWorkflowChecks"), { limit: 3 });
      const binding = reviews.length ? await evidenceBinding(reader, scope.org, row) : null;
      const statePreparation = { ...workflow, sources: row.material.sources.map(source => ({ id: source.id, kind: source.kind })),
        steps: workflow.steps.map(step => {
          const review = reviews.find(item => item.code === step.code && item.state === workflow.state);
          return { ...step, review: review ? { sourceIds: review.sourceIds, at: review.at, current: review.binding === binding } : null };
        }) };
      return { version: row.version, checkedAt: now, parcel: row.material.input.parcel ?? spatial?.parcel ?? null, profile, spatial: spatial ?? null, reconciliation, price: price ?? null, evidence, heirsStatus, result: shownFigures, complete: state.result.state === "COMPLETE", digitalTwin, evidenceLoop,
        cultivation: cultivationHistory(cultivation), valuationRange: valuationRange(shownFigures ?? {}, evidence?.count ?? 0, valuationAbstention),
        closureReview, collectiveCaseAlerts, statePreparation,
        valuationAbstention, buyout: null, gates, dispute, partition: partitionRow ? { parts: partitionRow.parts, check: partitionCheck(partitionRow.parts, land, living) } : null, landGuntas: +land.toFixed(2),
        next: nextSteps({ frozen: state.freezes.some(freeze => !freeze.liftedAt), disputed, blocked: spoiled, reasons: state.result.reasons,
          papersMissing: checklist(filing).papers.filter(item => !item.done && !["registrable", "ptclPermission", "minorCourtOrder", "akarbandTippan"].includes(item.code)).length,
          priceWaiting: Boolean(price && (!price.approvedBy || ((evidence?.count ?? 0) >= 5 && !price.salesReviewedBy))), ...(loan ? { loanInr: Number(loan) / 100 } : {}) }),
        jurisdiction: jurisdiction({ ...(profile.state ? { state: profile.state } : {}), ...(family?.answers.religion ? { religion: family.answers.religion } : {}), scheduledTribe: Boolean(profile.scheduledTribe), agricultural: profile.agricultural }),
        digipin: spatial?.dishaankGpsPin ? digipin(spatial.dishaankGpsPin.lat, spatial.dishaankGpsPin.lng) : null,
        elapsed: { form21: daysSince(filing.form21Date, now), order: daysSince(filing.orderDate, now) }, documents, holds, postMutation: mutation, superflow: superflow ?? null, disclaimer,
        filing, checklist: checklist(filing), exceptions: faults, heirs, limits, treeMismatch: treeMismatch(filing, state.people.length),
        priceWarnings: priceWarnings({ agricultural: profile.agricultural, ...(loan ? { loanInr: Number(loan) / 100 } : {}) }),
        transferCost: karnataka && figures && !figures.hardBlock && figures.realizableMidInr ? transferCost(figures.realizableMidInr) : null };
  }

  async reviewStateStep(scope: Scope, request: WriteInput, input: { state: StateCode; step: string; sourceIds: string[] }) {
    return this.write(scope, request, ["REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      const row = ctx.record!;
      const profile = await ctx.tx.get<Profile>(this.at(ctx.org, scope.id, "v2/profile"));
      const active = profile?.state ?? "KA";
      if (active !== input.state || !stateWorkflow(active, row.material.input.goal).steps.some(step => step.code === input.step)) throw conflict("STATE_WORKFLOW_CHANGED");
      if (input.sourceIds.some(id => !row.material.sources.some(source => source.id === id))) throw block("STATE_WORKFLOW_SOURCE_REQUIRED");
      const binding = await evidenceBinding(ctx.tx, ctx.org, row);
      ctx.tx.put(this.at(ctx.org, scope.id, "stateWorkflowChecks/" + input.step), {
        id: input.step, code: input.step, state: active, sourceIds: input.sourceIds, at: ctx.now, reviewer: ctx.member.uid, binding,
      });
      return { id: input.step, status: "STATE_WORKFLOW_REVIEWED" };
    });
  }

  async profile(scope: Scope, request: WriteInput, input: Profile) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      const before = await ctx.tx.get<Profile>(this.at(ctx.org, scope.id, "v2/profile"));
      onlyCentral(ctx, Boolean(before?.forgerySuspected) && !input.forgerySuspected);
      // The national parcel number, where known, allows one case per parcel however the village is spelt.
      if (input.ulpin) {
        const path = orgPath(ctx.org) + "/ulpins/" + digest([input.ulpin.replace(/\W/g, "").toUpperCase()]).slice(0, 32);
        const taken = await ctx.tx.get<{ caseId: string }>(path);
        if (taken && taken.caseId !== scope.id) throw conflict("PARCEL_ALREADY_HAS_CASE");
        ctx.tx.put(path, { caseId: scope.id });
      }
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/profile"), { id: "profile", ...input,
        landRegistryType: input.state && input.state !== "KA" ? "STATE_ROR" : input.landRegistryType });
      return { id: "profile", status: "LAND_PROFILE_SAVED" };
    });
  }

  /** Saving the parcel also checks the watchlist: a match holds the file and tells the subscriber that a file was opened, nothing more. */
  async spatial(scope: Scope, request: WriteInput, input: SpatialBody) {
    if (reconcile({ ...input, registry: "BHOOMI_RTC" }).invalidKharab) throw block("INVALID_KHARAB_AREA");
    let sends: (() => Promise<unknown>)[] = [];
    const receipt = await this.write(scope, request, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      sends = [];
      const before = await ctx.tx.get<SpatialBody & { id: string }>(this.at(ctx.org, scope.id, "v2/spatial"));
      onlyCentral(ctx, Boolean(before?.ptclGrantFlag) && !input.ptclGrantFlag);
      const price = await ctx.tx.get<PriceBody & { id: string }>(this.at(ctx.org, scope.id, "v2/price"));
      // Leaving the parcel out of this form must not skip the watchlist: the file already knows it.
      const parcel = input.parcel ?? ctx.record!.material.input.parcel;
      const hash = parcel ? parcelHash(parcel) : undefined;
      const indexPath = hash ? orgPath(ctx.org) + "/parcels/" + hash : undefined;
      const sharing = indexPath ? (await ctx.tx.get<{ caseIds: string[] }>(indexPath))?.caseIds ?? [] : [];
      for (const other of sharing.filter(id => id !== scope.id)) {
        const row = await ctx.tx.get<CaseRecord>(casePath(ctx.org, other));
        if (row && row.material.input.goal === ctx.record!.material.input.goal && !["CLOSED", "WITHDRAWN"].includes(row.stage)) throw conflict("PARCEL_HAS_OPEN_CASE");
      }
      const watchers = hash ? await ctx.tx.list<{ id: string; cipher: string; lastHeartbeatAt?: string; strikes?: number }>(orgPath(ctx.org) + "/watchlist", { filters: [["parcelLookupHash", "==", hash]], limit: 20 }) : [];
      // A subscription lapses after six months unless it is renewed.
      const current = watchers.filter(watcher => (watcher.strikes ?? 0) < 2).filter(watcher => !watcher.lastHeartbeatAt || hoursAfter(watcher.lastHeartbeatAt, 24 * 182) > ctx.now);
      const fresh: typeof watchers = [];
      for (const watcher of current) if (!await ctx.tx.get(this.at(ctx.org, scope.id, "holds/watch-" + watcher.id))) fresh.push(watcher);
      for (const watcher of fresh) {
        const to = await this.keys.open(watcher.cipher);
        ctx.tx.create(this.at(ctx.org, scope.id, "holds/watch-" + watcher.id), { id: "watch-" + watcher.id, code: "WATCHLIST_HEIR_DETECTED", at: ctx.now, expiresAt: hoursAfter(ctx.now, 72) });
        sends.push(() => this.telephony.sendSms({ templateId: "WATCHLIST_KN", vars: {}, to, attemptToken: "watch-" + watcher.id }));
      }
      if (indexPath && !sharing.includes(scope.id)) ctx.tx.put(indexPath, { id: hash, caseIds: [...sharing, scope.id].slice(-50) });
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/spatial"), { id: "spatial", ...input });
      // The second person approved a rate for this land. Change the land and it must be approved again.
      if (price && canonical({ ...before }) !== canonical({ id: "spatial", ...input })) {
        const again = { ...price };
        delete again.approvedBy;
        delete again.salesReviewedBy;
        delete again.capInr;
        ctx.tx.put(this.at(ctx.org, scope.id, "v2/price"), again);
      }
      return { id: "spatial", status: "SPATIAL_RECORD_SAVED" };
    });
    for (const send of sends) await send();
    return receipt;
  }

  /** The papers and office steps staff have seen. A family tree that disagrees with the declared list holds the file. */
  async filing(scope: Scope, request: WriteInput, input: Filing) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      const people = await ctx.tx.list<Person>(this.at(ctx.org, scope.id, "persons"), { limit: 41 });
      const before: Filing = await ctx.tx.get<Filing>(this.at(ctx.org, scope.id, "v2/filing")) ?? {};
      onlyCentral(ctx, liftable.some(code => before[code] && !input[code]) || permissions.some(code => input[code] && !before[code]));
      const path = this.at(ctx.org, scope.id, "holds/family-tree");
      const hold = await ctx.tx.get<{ releasedAt?: string }>(path);
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/filing"), { id: "filing", ...input, ...(ctx.member.role !== "OPERATOR" && input.treeAttestationNo ? { treeChecked: true } : {}) });
      if (treeMismatch(input, people.length)) ctx.tx.put(path, { id: "family-tree", code: "FAMILY_TREE_MISMATCH", at: ctx.now });
      else if (hold && !hold.releasedAt && ctx.member.role === "CENTRAL_REVIEWER") ctx.tx.put(path, { ...hold, releasedAt: ctx.now });
      return { id: "filing", status: "FILING_SAVED" };
    });
  }

  async price(scope: Scope, request: WriteInput, input: PriceBody) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      if (!await ctx.tx.get(this.at(ctx.org, scope.id, "v2/spatial"))) throw block("SPATIAL_RECORD_REQUIRED");
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/price"), { id: "price", ...input, enteredBy: ctx.member.uid });
      return { id: "price", status: "PRICE_INPUTS_SAVED" };
    });
  }

  /** The second person types the value they read themselves. Under 10% apart passes, 10 to 20% needs a central reviewer, more is refused. */
  async approvePrice(scope: Scope, request: WriteInput, input: { guidancePerAcreInr: number; salesReviewed?: boolean }) {
    return this.write(scope, request, ["REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      const path = this.at(ctx.org, scope.id, "v2/price");
      const price = await ctx.tx.get<PriceBody & { enteredBy?: string }>(path);
      if (!price) throw block("PRICE_INPUTS_REQUIRED");
      if (price.enteredBy === ctx.member.uid) throw block("SECOND_PERSON_REQUIRED");
      const gap = Math.abs(input.guidancePerAcreInr - price.guidancePerAcreInr) / price.guidancePerAcreInr;
      if (gap > 0.2) throw block("GUIDANCE_VALUES_DIFFER");
      if (gap >= 0.1 && ctx.member.role !== "CENTRAL_REVIEWER") throw block("CENTRAL_REVIEW_REQUIRED");
      // The lower of the two readings is used.
      ctx.tx.put(path, { ...price, guidancePerAcreInr: Math.min(price.guidancePerAcreInr, input.guidancePerAcreInr), approvedBy: ctx.member.uid, ...(input.salesReviewed ? { salesReviewedBy: ctx.member.uid } : {}) });
      return { id: "price", status: "PRICE_APPROVED" };
    });
  }

  async keepHold(scope: Scope, request: WriteInput, holdId: string) {
    return this.write(scope, request, ["CENTRAL_REVIEWER", "SAFETY_LEAD"], async ctx => {
      const path = this.at(ctx.org, scope.id, "holds/" + holdId);
      const hold = await ctx.tx.get<{ releasedAt?: string; expiresAt?: string }>(path);
      if (!hold?.expiresAt || !open(hold)) throw hidden();
      const kept = { ...hold };
      delete kept.expiresAt;
      ctx.tx.put(path, { ...kept, verifiedBy: ctx.member.uid });
      return { id: holdId, status: "HOLD_KEPT" };
    });
  }

  /** A proposal for who would take which part. It must fit the land; it decides nothing. */
  async partition(scope: Scope, request: WriteInput, input: { parts: Part[] }) {
    const view = await this.view(scope);
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      const people = await ctx.tx.list<Person>(this.at(ctx.org, scope.id, "persons"), { limit: 41 });
      const known = new Set(people.map(person => person.displayToken));
      if (input.parts.some(part => !known.has(part.token)) || new Set(input.parts.map(part => part.token)).size !== input.parts.length) throw block("FAMILY_GRAPH_INVALID");
      if (!view.landGuntas) throw block("SPATIAL_RECORD_REQUIRED");
      if (partitionCheck(input.parts, view.landGuntas, []).over) throw block("PARTITION_OVER_AREA");
      ctx.tx.put(this.at(ctx.org, scope.id, "v2/partition"), { id: "partition", parts: input.parts.map(part => ({ ...part, where: clean(part.where) })), at: ctx.now });
      return { id: "partition", status: "PARTITION_SAVED" };
    });
  }

  async disputeEntry(scope: Scope, request: WriteInput, input: Omit<DisputeEntry, "id">) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      if (input.date > ctx.now.slice(0, 10)) throw block("DATE_IN_FUTURE");
      const id = this.core.ids();
      ctx.tx.create(this.at(ctx.org, scope.id, "disputeLog/" + id), { id, ...input, note: clean(input.note) });
      return { id, status: "DISPUTE_STEP_SAVED" };
    });
  }

  /** A reviewer may take the appraiser's lower figure. It can never raise anything. */
  async appraisal(scope: Scope, request: WriteInput, input: { replyId: string }) {
    return this.write(scope, request, ["REVIEWER", "CENTRAL_REVIEWER"], async ctx => {
      const reply = await ctx.tx.get<{ role: string; highestInr?: number }>(this.at(ctx.org, scope.id, "guestReplies/" + input.replyId));
      const path = this.at(ctx.org, scope.id, "v2/price");
      const price = await ctx.tx.get<PriceBody>(path);
      if (reply?.role !== "APPRAISER" || !reply.highestInr || !price) throw hidden();
      ctx.tx.put(path, { ...price, capInr: Math.min(reply.highestInr, price.capInr ?? reply.highestInr) });
      return { id: "price", status: "APPRAISER_FIGURE_TAKEN" };
    });
  }

  async ocr(scope: Scope, image: { base64: string; mime: string; enhanceFadedScan?: boolean }) {
    await this.core.read(scope, async () => undefined, ["OPERATOR", "REVIEWER"]);
    sniff(Buffer.from(image.base64, "base64"), image.mime);
    return { ...await ocrImage(this.core.config.ocr, image), sha256: sha256(Buffer.from(image.base64, "base64")) };
  }

  /** Only the confirmed values and a digest are kept; the picture never is. */
  async document(scope: Scope, request: WriteInput, input: { docType: typeof docTypes[number]; sha256: string; sourceCapture?: { sha256: string; selectedAt: string }; aadhaarMaskingConfirmed: true; sourceReviewConfirmed?: boolean; ocrProvider: string; fields: DocFields; note?: string }) {
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      if (input.ocrProvider !== "TYPED_BY_STAFF" && input.sourceReviewConfirmed !== true) throw new LiRAError(422, "SOURCE_REVIEW_REQUIRED");
      if (input.sourceCapture && (!Number.isFinite(Date.parse(input.sourceCapture.selectedAt)) || new Date(input.sourceCapture.selectedAt).toISOString() !== input.sourceCapture.selectedAt)) throw new LiRAError(422, "INVALID_CAPTURE_TIME");
      const people = await ctx.tx.list<Person>(this.at(ctx.org, scope.id, "persons"), { limit: 41 });
      const id = this.core.ids();
      const found = diffDocument(input.fields, people.length);
      // A record naming more heirs, or showing a court stay, holds the file until a central reviewer releases it.
      for (const [code, hold] of [["MEMBER_NOT_DECLARED", "RECORD_NAMES_MORE_HEIRS"], ["COURT_STAY", "COURT_STAY_ON_RECORD"]] as const) {
        if (found.some(flag => flag.code === code)) ctx.tx.create(this.at(ctx.org, scope.id, "holds/doc-" + id + "-" + code), { id: "doc-" + id + "-" + code, code: hold, at: ctx.now });
      }
      ctx.tx.create(this.at(ctx.org, scope.id, "documents/" + id), { id, docType: input.docType, sha256Hash: input.sha256, ...(input.sourceCapture ? { sourceCapture: { ...input.sourceCapture, assurance: "CLIENT_REPORTED_UNVERIFIED", recordedAt: ctx.now } } : {}), aadhaarMaskingVerified: true,
        ocrProvider: input.ocrProvider, ...(input.sourceReviewConfirmed ? { sourceReviewConfirmed: true, sourceReviewedByUid: ctx.member.uid, sourceReviewedAt: ctx.now } : {}), structuredFields: input.fields, ...(input.note ? { note: guardText(input.note) } : {}),
        discrepancyFlags: found, uploadedByUid: ctx.member.uid, uploadedAtIST: istNow(ctx.now) });
      return { id, status: "DOCUMENT_RECORDED" };
    });
  }

  async releaseHold(scope: Scope, request: WriteInput, holdId: string) {
    return this.write(scope, request, ["CENTRAL_REVIEWER", "SAFETY_LEAD"], async ctx => {
      const path = this.at(ctx.org, scope.id, "holds/" + holdId);
      const hold = await ctx.tx.get<{ releasedAt?: string }>(path);
      if (!hold) throw hidden();
      if (hold.releasedAt) throw conflict("HOLD_ALREADY_RELEASED");
      const watcherPath = orgPath(ctx.org) + "/watchlist/" + holdId.slice(6);
      const watcher = holdId.startsWith("watch-") && (hold as { expiresAt?: string }).expiresAt ? await ctx.tx.get<{ strikes?: number }>(watcherPath) : undefined;
      ctx.tx.put(path, { ...hold, releasedAt: ctx.now, releasedBy: ctx.member.uid });
      if (watcher) ctx.tx.put(watcherPath, { ...watcher, strikes: (watcher.strikes ?? 0) + 1 });
      return { id: holdId, status: "HOLD_RELEASED" };
    });
  }

  /** Coercion and duress alerts: central and safety staff only. */
  async safetyAlerts(scope: Scope) {
    return this.core.read(scope, async (_row, reader, now) => ({ checkedAt: now,
      items: await reader.list<{ id: string; personId: string; at: string }>(this.at(scope.org, scope.id, "safetyAlerts"), { limit: 50 }) }), ["SAFETY_LEAD", "CENTRAL_REVIEWER"]);
  }

  async graph(scope: Scope) {
    const state = await this.core.read(scope, async (_row, reader) => this.files.state(reader, scope.org, scope.id), ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]);
    if (!this.core.config.neo4j) throw block("GRAPH_NOT_CONFIGURED");
    const token = new Map(state.people.map(person => [person.id, person.displayToken]));
    return syncFamily(this.core.config.neo4j, "CASE_" + digest([scope.org, scope.id]).slice(0, 8), state.people.map(person => ({ token: person.displayToken, kin: person.relationToDeceased.kin,
      alive: person.alive.state, ...(person.branchOf ? { parent: token.get(person.branchOf)! } : {}) })));
  }

  // ---------- Sealed dossiers ----------
  async dossier(scope: Scope, request: WriteInput, type: PackType) {
    return this.core.write(scope, request, { roles: staff, case: scope.id }, async ctx => {
      const view = await this.viewIn(scope, ctx.record!, ctx.tx, ctx.now);
      const extra = { state: await this.files.state(ctx.tx, scope.org, scope.id),
        attempts: await ctx.tx.list<{ id: string; personId: string; channel: string; outcome: string; scheduledAt: string }>(this.at(scope.org, scope.id, "attempts"), { limit: 200 }) };
      const { state } = extra;
      const token = new Map(state.people.map(person => [person.id, person.displayToken]));
      const shielded = new Set(state.people.filter(person => person.protected && !person.duressAt).map(person => person.id));
      const sure = new Map(view.heirs.map(heir => [heir.token, heir.assurance]));
      const heirs = state.people.map(person => ({ token: person.displayToken, status: person.duressAt ? "PENDING_PRIVATE_CONFIRMATION" : person.protected ? "PROTECTED" : person.contactStatus, assurance: sure.get(person.displayToken) ?? "" }));
      const count = (status: string) => state.people.filter(person => person.contactStatus === status).length;
      const disputed = count("HEARD_DISPUTED") + count("OBJECTION_PENDING");
      const payload = {
        type, caseCode: digest([scope.org, scope.id]).slice(0, 12), readiness: state.result.state,
        // Reasons name heirs by token, never by an internal id.
        reasons: [...new Set(state.result.reasons.map(reason => reason.split(":").map(part => token.get(part) ?? part).join(":")))], heirs,
        outreach: extra.attempts.filter(row => !shielded.has(row.personId)).map(row => ({ token: token.get(row.personId) ?? "", channel: row.channel, outcome: row.outcome, at: row.scheduledAt })).slice(0, 80),
        ...(type === "VAO_POUTHI" ? { documents: view.documents, land: view.reconciliation } : {}),
        ...(type === "BANK_COLLATERAL" ? { documents: view.documents, land: view.reconciliation, price: view.complete || view.result?.hardBlock ? view.result : null,
          valuationAbstention: view.valuationAbstention,
          guidanceSource: view.complete && !view.result?.hardBlock ? view.price?.guidanceSource ?? null : null,
          sales: view.complete && !view.result?.hardBlock ? view.price?.sales ?? [] : [],
          evidence: view.complete && !view.result?.hardBlock ? view.evidence : null } : {}),
        ...(type === "DLSA_APPEAL" ? { mediation: { eligible: view.gates.mediationEligible, reasons: view.gates.mediationBlockReasons }, postMutation: view.postMutation,
          appealNote: "Section 136(2) appeal to the Assistant Commissioner: the upgrade specification gives a 60-day window. LiRA does not count days; confirm the last date with DLSA." } : {}),
        ...(type === "ADVOCATE_EXCEPTION" ? { documents: view.documents, land: view.reconciliation, checklist: view.checklist, exceptions: view.exceptions } : {}),
        ...(type === "VAO_POUTHI" ? { checklist: view.checklist } : {}),
        limits: view.limits,
        disclaimer,
      };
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
      ctx.tx.put("verificationCases/" + hash, { org: ctx.org, caseId: scope.id, evidenceBinding: await evidenceBinding(ctx.tx, ctx.org, ctx.record!) });
      ctx.tx.put(chainPath, { id: "chain", hash, at: ctx.now });
      this.core.audit(ctx, "DOSSIER_SEALED", hash.slice(0, 32));
      return { id: hash.slice(0, 32), status: "DOSSIER_SEALED", version: ctx.record!.version,
        sealed: { payload, hash, prevHash: previous?.hash ?? "", certificate: certificate(hash, sealedAtIST, "LiRA desk (" + this.core.config.mode + ")") } };
    });
  }

  async verify(hash: string) {
    const record = await this.core.store.get<Record<string, unknown>>("publicVerifications/" + hash);
    if (!record) throw hidden();
    return { ...record, liveStatus: await this.liveStatus(hash, Number(record.heirCountTotal)) };
  }

  /** The seal proves what was true then; this says what is true now. */
  private async liveStatus(hash: string, sealedHeirs: number) {
    const link = await this.core.store.get<{ org: string; caseId: string; evidenceBinding?: string }>("verificationCases/" + hash);
    if (!link) return null;
    return this.core.store.transaction(async tx => {
      const row = await tx.get<CaseRecord>(casePath(link.org, link.caseId));
      const state = await this.files.state(tx, link.org, link.caseId);
      const chain = await tx.get<{ at: string }>(this.at(link.org, link.caseId, "v2/chain"));
      if (state.freezes.some(freeze => !freeze.liftedAt)) return "FROZEN";
      if (state.people.some(person => person.contactStatus === "HEARD_DISPUTED" || person.contactStatus === "OBJECTION_PENDING")) return "SUPERSEDED_BY_OBJECTION";
      if (!row || !link.evidenceBinding || link.evidenceBinding !== await evidenceBinding(tx, link.org, row)) return "CHANGED_SINCE_SEALED";
      // Silence is never shown as "nothing wrong": only a file that is complete today can be relied on.
      if (!state.rules || state.people.length !== sealedHeirs) return "CHANGED_SINCE_SEALED";
      const listed = new Set(state.rules.contactList.map(row => row.personId));
      if (state.people.some(person => listed.has(person.id) && person.contactStatus !== "HEARD_CONFIRMED")) return "NOT_EVERYONE_HEARD";
      if (state.result.state !== "COMPLETE") return "OPEN_POINTS";
      return chain && hoursAfter(chain.at, 24 * 30) < this.core.clock() ? "OLDER_THAN_30_DAYS" : "NO_OBJECTION_SINCE";
    });
  }

  // ---------- Pre-emptive watchlist (no sign-in) ----------
  async watch(org: string, input: WatchBody) {
    const number = normalizeNumber("MOBILE", input.phone);
    if (!number) throw block("INVALID_NUMBER");
    const { preferredLanguage, relationshipClaimed, district, taluk, hobli, village, surveyNumber, hissaNumber } = input;
    const parcel = { district, taluk, hobli, village, surveyNumber, hissaNumber };
    await this.core.served(org);
    const lookup = await this.keys.lookup(number);
    const hash = parcelHash(parcel);
    const id = digest([hash, lookup]).slice(0, 32);
    const cipher = await this.keys.seal(number);
    const told = await this.core.store.transaction(async tx => {
      const now = this.core.clock();
      const path = orgPath(org) + "/watchlist/" + id;
      // Subscribing again must not wipe the record of earlier false alarms.
      const strikes = (await tx.get<{ strikes?: number }>(path))?.strikes ?? 0;
      // The file may already be open: a late subscriber holds it just the same.
      const caseIds = strikes < 2 ? (await tx.get<{ caseIds: string[] }>(orgPath(org) + "/parcels/" + hash))?.caseIds ?? [] : [];
      const fresh: string[] = [];
      for (const caseId of caseIds) if (!await tx.get(this.at(org, caseId, "holds/watch-" + id))) fresh.push(caseId);
      tx.put(path, { id, parcelLookupHash: hash, ...parcel, cipher, phoneLast2: number.slice(-2), preferredLanguage, relationshipClaimed, strikes,
        dpdpConsentLoggedAt: now, lastHeartbeatAt: now, active: true });
      for (const caseId of fresh) tx.create(this.at(org, caseId, "holds/watch-" + id), { id: "watch-" + id, code: "WATCHLIST_HEIR_DETECTED", at: now, expiresAt: hoursAfter(now, 72) });
      return fresh.length;
    });
    if (told) await this.telephony.sendSms({ templateId: "WATCHLIST_KN", vars: {}, to: number, attemptToken: "watch-" + id });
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
    // With no real UPI ID configured the QR opens LiRA's own test page, never a upi:// link a phone could actually pay.
    const vpa = this.core.config.upi?.vpa;
    return this.write(scope, request, ["OPERATOR", "REVIEWER"], async ctx => {
      const amount: number = input.stage === "RETAINER" ? tiers[input.tier].retainer : tiers[input.tier].balance;
      if (!amount) throw block("NOTHING_TO_PAY_AT_THIS_STAGE");
      const id = this.core.ids();
      const token = vpa ? "" : randomBytes(16).toString("hex");
      if (token) ctx.tx.put("testPayments/" + token, { org: ctx.org, caseId: scope.id, txId: id });
      ctx.tx.create(orgPath(ctx.org) + "/paymentLedger/" + id, { id, caseId: scope.id, pricingTier: input.tier, stage: input.stage, amountInr: amount, status: "PENDING",
        ...(vpa ? { upiDeepLink: upiLink(vpa, this.core.config.upi!.payee, id.slice(0, 20), amount) } : { testPayUrl: (this.core.config.testPayBase ?? "") + "/pay/" + token }), neutralFundAllocationInr: neutralShare(amount) });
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

  /** What the scanned test page shows: an amount and a state, nothing about the case. */
  async testPayment(token: string) {
    const link = await this.core.store.get<{ org: string; txId: string }>("testPayments/" + token);
    const row = link && await this.core.store.get<{ amountInr: number; status: string }>(orgPath(link.org) + "/paymentLedger/" + link.txId);
    if (!row) throw hidden();
    return { amountInr: row.amountInr, status: row.status };
  }

  /** The person who scanned chooses the outcome. No money moves, so it never counts as VERIFIED and adds nothing to the fund. */
  async testPay(token: string, outcome: "SUCCESS" | "FAILURE") {
    const link = await this.core.store.get<{ org: string; caseId: string; txId: string }>("testPayments/" + token);
    if (!link) throw hidden();
    await this.core.store.transaction(async tx => {
      const path = orgPath(link.org) + "/paymentLedger/" + link.txId;
      const row = await tx.get<{ status: string }>(path);
      const record = await tx.get<CaseRecord>(casePath(link.org, link.caseId));
      if (!row || !record) throw hidden();
      if (row.status !== "PENDING") return;
      const now = this.core.clock();
      tx.put(path, { ...row, status: outcome === "SUCCESS" ? "TEST_PAID" : "TEST_FAILED", testReference: "TEST-" + token.slice(0, 12).toUpperCase(), verifiedAtIST: istNow(now) });
      tx.put(casePath(link.org, link.caseId), { ...record, version: record.version + 1, updatedAt: now });
    });
    return this.testPayment(token);
  }

  /** Institutional billing never blocks outreach. */
  async assertOutreachAllowed(scope: Scope) {
    void scope;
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
