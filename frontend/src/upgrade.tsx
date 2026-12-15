/** Screens for the upgrade: land and price, record scanning, fees, sealed dossiers, extra agents and the two public pages. */
import { useContext, useEffect, useRef, useState, type PointerEvent as Press } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { stateCodes, stateName, stateWorkflow, type StateCode } from "../../packages/domain/v2/states.js";
import { collectiveCandidates, institutionalEconomics } from "../../packages/domain/v2/collective.js";
import { earlyDetection, familyConsequence, goalPathways, householdSheet, institutionalRoi, stateExpansion, syntheticValuationExample, type LifeEvent } from "../../packages/domain/v2/strategy.js";
import { alternativePaths, minimumSafeExpense, prioritizeInterventions, renewalAnalysis, understandingCheck } from "../../packages/domain/v2/founder.js";
import { org, request, session, type Person } from "./api";
import { Icon } from "./art";
import type { Case } from "./case";
import { Land } from "./land";
import { GuestLinks } from "./guest";
import { fromHectare } from "../../packages/domain/v2/paperwork.js";
import { DisputeCard, InheritanceApplication, ObjectionLetter, PartitionCard } from "./papers";
import { useDoers } from "./agent";
import { celebrate } from "./motion";
import { boundedCrop } from "./crop";
import { PrivateVoice } from "./private-voice";
import { StatePreparation } from "./state-preparation";
import { Badge, Button, Card, Check, Empty, Field, Form, Select, State, ToastContext, useLoad, useSave, useText } from "./ui";

const is = (...roles: string[]) => roles.includes(session!.role);
const rupees = (value: number | null | undefined) => value === null || value === undefined ? "—" : "₹" + value.toLocaleString("en-IN");

/* eslint-disable @typescript-eslint/no-explicit-any -- the upgrade view is one server document; the server validates every write. */
type View = any;
const useView = (kase: Case) => {
  const view = useLoad<View>(kase.base + "/upgrades");
  useEffect(() => {
    const refresh = () => view.reload();
    addEventListener("lira:draft-synced", refresh);
    return () => removeEventListener("lira:draft-synced", refresh);
  }, [view.reload]);
  const write = async (path: string, body: unknown = {}) => {
    const done = await kase.write<{ status?: string }>(path, body);
    if (!(kase.offlineDrafts && (path === "/documents" || path === "/land-profile"))) view.reload();
    return done;
  };
  return { view, write };
};
const flagsOf = (names: string[], values: Record<string, string>) => Object.fromEntries(names.map(name => [name, values[name] === "on"]));
const numbers = (names: string[], values: Record<string, string>) => Object.fromEntries(names.map(name => [name, Number(values[name] ?? 0)]));

function TwinPanel({ kase, twin, closureReview, collectiveCaseAlerts, evidenceLoop, state, valuationRange: range, cultivation, onRefresh }: { kase: Case; twin: any; closureReview: any; collectiveCaseAlerts: any[]; evidenceLoop: any; state: StateCode; valuationRange: any; cultivation: any[]; onRefresh: () => void }) {
  const [starts, setStarts] = useState(150);
  const [fixedCost, setFixedCost] = useState(1500);
  const [variableCost, setVariableCost] = useState(20);
  const [minutesSaved, setMinutesSaved] = useState(15);
  const [staffCost, setStaffCost] = useState(180);
  const [travelCost, setTravelCost] = useState(0);
  const [wages, setWages] = useState(0);
  const [documentCost, setDocumentCost] = useState(0);
  const [lifeEvent, setLifeEvent] = useState<LifeEvent>("RECORD_CHANGED");
  const [exampleAcres, setExampleAcres] = useState(2);
  const [appraisalCost, setAppraisalCost] = useState(3000);
  const [chosenAnswer, setChosenAnswer] = useState("");
  const [usefulShare, setUsefulShare] = useState(50);
  const [checkChoice, setCheckChoice] = useState("SKETCH");
  const [wrongMatch, setWrongMatch] = useState(false);
  const [familyObjection, setFamilyObjection] = useState(false);
  const collective = useLoad<any>(is("CENTRAL_REVIEWER") ? kase.base + "/collective" : null);
  const economics = institutionalEconomics({ starts, feeInr: 5700, fixedCostInr: fixedCost, variableCostPerStartInr: variableCost, minutesSavedPerStart: minutesSaved, staffCostPerHourInr: staffCost });
  const example = collectiveCandidates(Array.from({ length: 8 }, (_, i) => ({ caseId: "F" + (i + 1), district: "Demo district", taluk: "Demo taluk", village: "Demo village", parentSurvey: "42", subdivision: String(i + 1), sourceKind: "SKETCH", issuer: "Demo survey office", reference: "SK-42", version: "v1", discrepancy: "EXTENT", reviewed: true })));
  const consequence = familyConsequence(example[0]?.caseIds ?? [], false);
  const household = householdSheet(twin, state, { travelInr: travelCost, lostWagesInr: wages, documentInr: documentCost });
  const expansion = stateExpansion(state);
  const trigger = earlyDetection(lifeEvent, twin);
  const valuationExample = syntheticValuationExample([20, 22, 24, 25, 29], exampleAcres);
  const roi = institutionalRoi(collective.data?.measuredImpact ?? { observed: { cases: 0, staffMinutesSaved: 0 } }, staffCost, 5700);
  const expense = minimumSafeExpense(twin, { appraisalInr: appraisalCost, documentCopyInr: documentCost, travelInr: travelCost, lostWagesInr: wages });
  const renewal = renewalAnalysis({ starts, feeInr: 5700, fixedCostInr: fixedCost, variableCostPerFileInr: variableCost, minutesSavedPerFile: minutesSaved, hourlyValueInr: staffCost, usableShare: usefulShare / 100 });
  const fictionalPriority = prioritizeInterventions([
    { id: "SKETCH", label: "Review shared sketch", verified: checkChoice === "SKETCH" && !wrongMatch, minutes: 60,
      cases: Array.from({ length: 6 }, (_, i) => ({ id: "F" + (i + 1), remaining: i === 4 ? ["HEIR_CHECK"] : i === 5 ? ["CHARGE_CHECK"] : i === 1 && familyObjection ? ["OBJECTION"] : [] })) },
    { id: "CHECKLIST", label: "Clarify returned office checklist", verified: checkChoice === "CHECKLIST", minutes: 60,
      cases: [{ id: "F7", remaining: [] }, { id: "F8", remaining: [] }] },
  ]);
  const [goal, setGoal] = useState("LOAN");
  const [change, setChange] = useState("ADD_MISSING_HEIR");
  const [clearCharge, setClearCharge] = useState(false);
  const [comparison, setComparison] = useState<{ before: any; after: any }>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const compare = async () => {
    setWorking(true); setError("");
    try {
      const before = await request<any>(kase.base + "/what-if", { body: { goal, change: "CURRENT" } });
      const after = await request<any>(kase.base + "/what-if", { body: { goal, change: clearCharge ? [...new Set([change, "CLEAR_CHARGE"])] : change } });
      setComparison({ before, after });
    } catch { setError("Could not calculate this scenario. Try again."); }
    finally { setWorking(false); }
  };
  return <Card title="Land rights digital twin" tone="warn">
    <p className="muted">A case model built from recorded evidence. The simulation changes no saved record and gives no legal or bank approval.</p>
    <div className="row">{twin.synthetic && <Badge>SIMULATED CASE</Badge>}<Badge>Parcel {twin.parcel ?? "unrecorded"}</Badge><Badge>{twin.people.length} people</Badge><Badge>{twin.sources.length} sources</Badge><Badge>{twin.valuation.comparableCount} reviewed sales</Badge></div>
    <div className="grid" style={{ marginTop: "1rem" }}><div className="tile"><h3>Minimum safe expense plan</h3>
      <label>Optional appraisal estimate ₹<input aria-label="Optional appraisal estimate" type="number" min="0" value={appraisalCost} onChange={e => setAppraisalCost(Math.max(0, Number(e.target.value) || 0))} /></label>
      <p>Potentially deferred {rupees(expense.potentiallyDeferredInr)}. Estimated travel and wages {rupees(expense.unavoidableEstimateInr)}.</p>
      <p>First ask the relevant desk to confirm the current record and required papers.</p><ul>{expense.defer.map(item => <li key={item.action}>{item.action} · {rupees(item.estimateInr)} · {item.reason}</li>)}</ul><small>{expense.warning}</small></div>
      <div className="tile"><h3>Case valuation range</h3><Badge tone={range?.status === "INDICATIVE" ? "info" : "warn"}>{range?.status ?? "ABSTAINED"}</Badge>
        {range?.status === "INDICATIVE" ? <p>{rupees(range.lowInr)} to {rupees(range.highInr)} · confidence {range.confidence}</p> : <p>No supported range · {range?.reason}</p>}
        <small>Model range is uncalibrated until independently tested against held-out transactions. A qualified valuer decides appraisal.</small></div></div>
    <details><summary>Check family understanding</summary><p>Before spending money on an appraisal, what is the first safe action?</p>
      <label>Choose an answer <select aria-label="Family understanding answer" value={chosenAnswer} onChange={e => setChosenAnswer(e.target.value)}><option value="">Choose</option><option value="PAY_NOW">Pay for an appraisal now</option><option value="ASK_FIRST">Ask the desk or lender what evidence it requires</option></select></label>
      {chosenAnswer && <p role="status">{understandingCheck("ASK_FIRST", chosenAnswer).next}</p>}<small>An assisted reader should help when the answer is misunderstood.</small></details>
    <details><summary>Alternative resolution paths</summary><p>Review the evidence needed for each separate goal.</p>
      <ul>{alternativePaths(twin).map(path => <li key={path.goal}>{path.goal} · {path.remaining} open checks · {path.firstReview}</li>)}</ul></details>
    <details><summary>Reported cultivation history</summary><p>These accounts describe reported use. They do not establish a surveyed boundary or ownership.</p>
      <ul>{cultivation.map((item, i) => <li key={i}>{item.asOf} · {item.description} · source {item.source} · {item.status}</li>)}</ul>
      <Form busy={kase.busy} submit="Record cultivation account" onSubmit={async values => { const result = await kase.write("/cultivation", values); onRefresh(); return result; }}>
        <Field label="As of"><input name="asOf" type="date" required /></Field><Field label="Reported use"><input name="description" maxLength={300} required /></Field>
        <Field label="Source of account"><input name="source" maxLength={150} required /></Field></Form></details>
    <details><summary>Private co-heir participation</summary><p>Every possible heir can review their own information, object or withdraw consent. Silence remains unresolved. Shared-phone risks need a private assisted route.</p></details>
    <div className="grid" style={{ marginTop: "1rem" }}>
      <div className="tile"><h3>Four separate goals</h3><p>Inheritance and mutation, partition, sale, and borrowing each receive their own preparation path.</p>
        {goalPathways(twin).map(path => <p key={path.goal}><Badge tone={path.blockers.length ? "warn" : "ok"}>{path.goal}</Badge> {path.nextAction} · {path.blockers.length} review steps</p>)}
        <small>These are evidence preparation paths. A competent authority decides the outcome.</small></div>
      <div className="tile"><h3>Household action and expense sheet</h3><p>Parcel {household.parcel ?? "unrecorded"} · {stateName(state)}</p>
        <label>Travel estimate ₹<input aria-label="Travel estimate" type="number" min="0" value={travelCost} onChange={e => setTravelCost(Math.max(0, Number(e.target.value) || 0))} /></label>
        <label>Lost wages estimate ₹<input aria-label="Lost wages estimate" type="number" min="0" value={wages} onChange={e => setWages(Math.max(0, Number(e.target.value) || 0))} /></label>
        <label>Documents estimate ₹<input aria-label="Documents estimate" type="number" min="0" value={documentCost} onChange={e => setDocumentCost(Math.max(0, Number(e.target.value) || 0))} /></label>
        <p>Estimated household expense {rupees(household.costs.totalInr)}</p><small>{household.disclaimer}</small></div>
    </div>
    <details><summary>Early detection from a life event</summary><label>Reported event <select aria-label="Reported life event" value={lifeEvent} onChange={e => setLifeEvent(e.target.value as LifeEvent)}>
      {["DEATH", "MARRIAGE", "INHERITANCE", "SALE_INTENT", "BORROW_INTENT", "RECORD_CHANGED"].map(event => <option key={event} value={event}>{event.replaceAll("_", " ")}</option>)}</select></label>
      <p>{trigger.action}</p><p>{trigger.recordedIssues.length} recorded issues to review.</p>
      {evidenceLoop?.impact?.status === "REVIEW_REQUIRED" && <p role="alert">Saved evidence changed: {[...evidenceLoop.impact.changed, ...evidenceLoop.impact.added, ...evidenceLoop.impact.removed].join(", ")}. Recheck dependent conclusions and packets.</p>}
      <small>{trigger.disclaimer}</small></details>
    <details><summary>State expansion readiness</summary><p>{expansion.recordName ?? "Local record name needs confirmation"} · {expansion.localRuleStatus.replaceAll("_", " ")}</p>
      <ul>{expansion.checks.map(check => <li key={check}>{check}</li>)}</ul><small>{expansion.disclaimer}</small></details>
    {collectiveCaseAlerts?.some(item => item.status === "RECHECK_SOURCE") && <p className="notice notice-bad" role="alert">A reviewed shared source changed in this case. Recheck the earlier group decision before using it.</p>}
    <div className="grid" style={{ marginTop: "1rem" }}>
      <div className="tile"><h3>Financial opportunity finder</h3><p className="muted">Enquiry options based on the recorded goal and amount.</p>
        {twin.financial?.routes.map((route: any) => <p key={route.id}><Badge tone={route.relevant ? "ok" : "warn"}>{route.relevant ? "Ask about this" : "Not ready"}</Badge> {route.action}<br /><small>{route.reason}</small></p>)}
        <small>{twin.financial?.disclaimer}</small></div>
      <div className="tile"><h3>Closure verification</h3><Badge tone={twin.closure?.status === "READY_FOR_HUMAN_CLOSURE" ? "ok" : "warn"}>{twin.closure?.status?.replaceAll("_", " ")}</Badge>
        {closureReview && <p><Badge tone={closureReview.status === "CURRENT" ? "ok" : "bad"}>Recorded review {closureReview.status}</Badge></p>}
        <ul>{twin.closure?.steps.map((step: any) => <li key={step.name}>{step.done ? "✓" : "○"} {step.name}</li>)}</ul>
        {is("CENTRAL_REVIEWER") && twin.closure?.status === "READY_FOR_HUMAN_CLOSURE" && <Button onClick={() => void kase.write("/closure-review", {})}>Record closure review</Button>}
        <small>An issued packet alone does not close a case.</small></div>
    </div>
    <details><summary>Collective resolution · synthetic village example</summary><p>Eight fictional files refer to one reviewed source identifier. A shared check can inform each file, while each outcome remains separate.</p>
      <h3>Government intervention prioritization</h3><p>Choose one hour of staff work. The result is a next-review preview for fictional families.</p>
      <label>Intervention <select aria-label="Intervention choice" value={checkChoice} onChange={e => setCheckChoice(e.target.value)}><option value="SKETCH">Review shared sketch</option><option value="CHECKLIST">Clarify office checklist</option><option value="NONE">No source check yet</option></select></label>
      <label><input type="checkbox" checked={wrongMatch} onChange={e => setWrongMatch(e.target.checked)} /> Sketch belongs to another survey</label>
      <label><input type="checkbox" checked={familyObjection} onChange={e => setFamilyObjection(e.target.checked)} /> File F2 has a separate objection</label>
      <ul>{fictionalPriority.map(item => <li key={item.id}>{item.label} · {item.advancingToNextReview} of {item.possibleCases} can reach next review
        <ul>{item.cases.map(file => <li key={file.id}>{file.id} · {file.status} {file.remaining.join(", ")}</li>)}</ul></li>)}</ul>
      <p><Badge>SIMULATED BATCH</Badge> {example[0]?.count ?? 0} linked files · {example[0]?.status?.replaceAll("_", " ")}</p>
      <p>{example[0]?.action}</p>
      <h4>Multi-family consequence preview</h4><p>If the shared source needs correction, each linked family's packet needs independent review.</p>
      <ul>{consequence.map(item => <li key={item.caseId}>{item.caseId} · {item.packetStatus} · {item.action}</li>)}</ul>
      <label>Files started in a 90 day pilot <input type="range" min="10" max="200" step="10" value={starts} onChange={event => setStarts(Number(event.target.value))} /> {starts}</label>
      <label>Fixed costs ₹<input type="number" min="0" max="1000000" value={fixedCost} onChange={event => setFixedCost(Math.max(0, Number(event.target.value) || 0))} /></label>
      <label>Cost per file ₹<input type="number" min="0" max="100000" value={variableCost} onChange={event => setVariableCost(Math.max(0, Number(event.target.value) || 0))} /></label>
      <label>Minutes saved per file <input type="number" min="0" max="1000" value={minutesSaved} onChange={event => setMinutesSaved(Math.max(0, Number(event.target.value) || 0))} /></label>
      <label>Desk staff cost per hour ₹<input type="number" min="0" max="100000" value={staffCost} onChange={event => setStaffCost(Math.max(0, Number(event.target.value) || 0))} /></label>
      <p>At a proposed ₹5,700 institutional fee, operator surplus is {rupees(economics.operatorSurplusInr)}. Desk time value less fee is {rupees(economics.deskNetInr)}. The desk needs {economics.breakEvenMinutesPerStart?.toFixed(1) ?? "an unknown number of"} minutes saved per file to cover that fee through staff time alone.</p>
      <h3>Institutional renewal analysis</h3><label>Useful share of saved time <input aria-label="Useful share of saved time" type="range" min="0" max="100" step="5" value={usefulShare} onChange={e => setUsefulShare(Number(e.target.value))} /> {usefulShare}%</label>
      <p>{renewal.status.replaceAll("_", " ")} · provider surplus {rupees(renewal.providerSurplusInr)} · buyer net {rupees(renewal.buyerNetInr)}</p><small>{renewal.caveat}</small>
      <small>Pricing and time savings are hypotheses. Measure real costs, volume and repeat visits before sale.</small></details>
    {is("CENTRAL_REVIEWER") && <details><summary>Shared source review · organization cases</summary>
      <State loading={collective.loading} error={collective.error} />
      <p>{collective.data?.examinedCases ?? 0} cases examined. {collective.data?.truncated && "Search reached the 20,000 case safety limit; result is incomplete."}</p>
      <h3>Government workload view</h3><p>{collective.data?.impact?.sourceGroupsForReview ?? 0} shared source groups · {collective.data?.impact?.caseLinksForReview ?? 0} case links to review</p>
      <p>{collective.data?.impact?.observedReports ?? 0} staff-reported observed cases · {collective.data?.impact?.syntheticReports ?? 0} synthetic cases</p>
      <p>Staff-reported before and after totals · Repeat visits saved {collective.data?.impact?.visitsSaved ?? "unmeasured"} · Staff minutes saved {collective.data?.impact?.staffMinutesSaved ?? "unmeasured"} · Household cost avoided {collective.data?.impact?.householdCostsAvoidedInr == null ? "unmeasured" : rupees(collective.data.impact.householdCostsAvoidedInr)}</p>
      <h3>Institutional ROI</h3><p>{roi.status.replaceAll("_", " ")} · {roi.observedCases} observed cases · staff time value {rupees(roi.measuredTimeValueInr)} · proposed fee {rupees(roi.feeInr)} · net {rupees(roi.netInr)}</p><small>{roi.disclaimer}</small>
      <h3>Manual preparation comparison</h3><p>{collective.data?.manualComparison?.status?.replaceAll("_", " ") ?? "NOT MEASURED"} · {collective.data?.manualComparison?.pairedCases ?? 0} paired cases</p>
      <h3>Independent outcome benchmark</h3><p>{collective.data?.independentBenchmark?.verifiedPairs ?? 0} second-reviewed observed pairs · {collective.data?.independentBenchmark?.status?.replaceAll("_", " ")}</p><small>{collective.data?.independentBenchmark?.limitation}</small>
      <p>Manual {collective.data?.manualComparison?.manual?.visits ?? 0} visits / {collective.data?.manualComparison?.manual?.staffMinutes ?? 0} staff minutes · LiRA assisted {collective.data?.manualComparison?.liraAssisted?.visits ?? 0} visits / {collective.data?.manualComparison?.liraAssisted?.staffMinutes ?? 0} staff minutes</p>
      <small>{collective.data?.manualComparison?.limitation}</small>
      {collective.data?.currentImpact?.provenance === "OBSERVED" && !collective.data.currentImpact.independentlyVerified && <details><summary>Second reviewer check for this case</summary>
        <p>The person who entered the measurement cannot verify it. Inspect the source records for both periods.</p>
        <Form busy={kase.busy} submit="Record second review" onSubmit={async values => { const result = await kase.write("/impact-second-review", values); collective.reload(); return result; }}>
          <Field label="Evidence reference"><input name="evidenceReference" required maxLength={300} /></Field></Form></details>}
      <h3>Government return reasons</h3>{collective.data?.returnReasons?.length ? <ul>{collective.data.returnReasons.map((item: any) => <li key={item.code}>{item.code} · {item.observed} observed, {item.synthetic} synthetic · {item.action}</li>)}</ul> : <p>No office return reasons recorded.</p>}
      <h3>Government intervention priorities</h3><p>Possible cases are a workload signal. Only reviewed sources can advance to the next case review.</p>
      <ul>{collective.data?.priorities?.map((item: any) => <li key={item.id}>{item.label} · {item.possibleCases} linked files · {item.advancingToNextReview} eligible for next review · {item.verified ? "reviewed source" : "source check required"}</li>)}</ul>
      <h3>Conflicting office requirements</h3>{collective.data?.requirementConflicts?.length ? <ul>{collective.data.requirementConflicts.map((item: any) => <li key={item.code}>{item.code} · {item.entries.map((entry: any) => entry.office + ": " + entry.requirement).join(" / ")} · {item.action}</li>)}</ul> : <p>No observed conflicting office requirements recorded.</p>}
      <details><summary>Record an office return reason</summary><Form busy={kase.busy} submit="Save return reason" onSubmit={async values => { const result = await kase.write("/office-return", values); collective.reload(); return result; }}>
        <Field label="Reason code"><input name="code" pattern="[A-Z][A-Z0-9_ -]*" minLength={2} maxLength={80} required /></Field>
        <Field label="Evidence type"><Select name="provenance" options={["SYNTHETIC", "OBSERVED"]} /></Field>
        <Field label="Office name"><input name="office" maxLength={100} /></Field><Field label="Requirement described"><input name="requirement" maxLength={200} /></Field>
        <Field label="Office note or synthetic scenario"><input name="note" required maxLength={300} /></Field></Form></details>
      <ul>{Object.entries(collective.data?.impact?.stageCounts ?? {}).map(([stage, count]) => <li key={stage}>{stage.replaceAll("_", " ")} · {String(count)}</li>)}</ul>
      {collective.data?.staleReviews?.length > 0 && <div className="notice notice-bad" role="alert"><strong>{collective.data.staleReviews.length} prior shared-source decisions need review</strong>
        <ul>{collective.data.staleReviews.map((item: any) => <li key={item.id}>{item.caseIds.length} affected cases · {item.action}</li>)}</ul></div>}
      <details><summary>Record this case's before and after measurement</summary><Form busy={kase.busy} submit="Save measurement" onSubmit={async values => {
        const result = await kase.write("/impact-measurement", { provenance: values.provenance,
          ...Object.fromEntries(["repeatVisitsBefore", "repeatVisitsAfter", "staffMinutesBefore", "staffMinutesAfter", "householdCostBeforeInr", "householdCostAfterInr", "householdTravelMinutesBefore", "householdTravelMinutesAfter"].map(key => [key, Number(values[key])])),
          note: values.note }); collective.reload(); return result;
      }}><Field label="Evidence type"><Select name="provenance" options={["SYNTHETIC", "OBSERVED"]} /></Field>
        {["repeatVisitsBefore", "repeatVisitsAfter", "staffMinutesBefore", "staffMinutesAfter", "householdCostBeforeInr", "householdCostAfterInr", "householdTravelMinutesBefore", "householdTravelMinutesAfter"].map(key =>
          <Field key={key} label={key}><input name={key} type="number" min="0" required /></Field>)}
        <Field label="Measurement source"><input name="note" required maxLength={300} /></Field></Form></details>
      {collective.data?.candidates?.length ? <ul>{collective.data.candidates.map((item: any) => <li key={item.id}>{item.source.village} / {item.source.parentSurvey} · {item.source.reference} v{item.source.version} · {item.count} cases. {item.action}
        <details><summary>Preview affected families</summary><ul>{familyConsequence(item.caseIds, item.review?.status === "CURRENT" && item.review?.decision === "SHARED_SOURCE_CONFIRMED").map(impact =>
          <li key={impact.caseId}>{impact.caseId} · {impact.packetStatus} · {impact.action}</li>)}</ul></details>
        {item.review && <Badge tone={item.review.status === "CURRENT" ? "ok" : "warn"}>{item.review.decision.replaceAll("_", " ")} · {item.review.status}</Badge>}
        {item.caseIds.includes(kase.id) && <Form busy={kase.busy} submit="Record shared source review" onSubmit={async values => {
          const result = await kase.write("/collective/review", { candidateId: item.id, decision: values.decision, note: values.note }); collective.reload(); return result;
        }}><Field label="Decision"><Select name="decision" options={["SHARED_SOURCE_CONFIRMED", "FALSE_MATCH"]} /></Field>
          <Field label="Reason"><input name="note" required maxLength={300} /></Field></Form>}
      </li>)}</ul> : <p>No reviewed shared source candidates.</p>}
      <small>{collective.data?.disclaimer}</small></details>}
    <div className="grid" style={{ marginTop: "1rem" }}>
      <div className="tile"><h3>Early warning</h3><p>{twin.issues.length} recorded problems or missing checks. {twin.issues.filter((item: any) => item.severity === "BLOCK").length} need resolution before a safe handoff.</p>
        <small>These are case preparation warnings. No future dispute is predicted.</small></div>
      <div className="tile"><h3>Valuation trust</h3><Badge tone={twin.valuation.status === "INDICATIVE" ? "info" : "warn"}>{twin.valuation.status}</Badge>
        <p>{twin.valuation.comparableCount} reviewed sales · {twin.valuation.reason}</p><small>See the land and price evidence below for the basis and exclusions.</small>
        <details><summary>Successful valuation example · synthetic</summary><p>Five fictional comparable sales at ₹20, ₹22, ₹24, ₹25 and ₹29 lakh per acre give a median of ₹{valuationExample.medianLakhPerAcre} lakh per acre.</p>
          <label>Example acres <input aria-label="Example acres" type="range" min="0.5" max="5" step="0.5" value={exampleAcres} onChange={e => setExampleAcres(Number(e.target.value))} /> {exampleAcres}</label>
          <p>Gross arithmetic reference ₹{valuationExample.grossReferenceLakh} lakh.</p><small>{valuationExample.caveat}</small></details></div>
    </div>
    <div className="tiles" style={{ marginTop: "1rem" }}>
      {twin.facts.map((fact: any) => <div className="tile" key={fact.label}><span className="muted">{fact.label}</span><strong>{fact.value}</strong><small>{fact.source}</small></div>)}
    </div>
    <details><summary>Family and source trail</summary><div className="row">{twin.people.map((person: any) => <Badge key={person.token}>{person.token} · {person.relation} · {person.source}</Badge>)}</div>
      <ul>{twin.sources.map((source: any) => <li key={source.id}>{source.kind} · {source.assurance} · {source.id}</li>)}</ul></details>
    <details open><summary>Contradictions and missing checks ({twin.issues.length})</summary>
      {twin.issues.length ? <ul>{twin.issues.map((issue: any, i: number) => <li key={issue.code + i}><strong>{issue.code.replaceAll("_", " ")}</strong> · {issue.evidence.join(", ")} · {issue.action}</li>)}</ul> : <p>No contradiction found in the recorded fields.</p>}</details>
    <div className="row" style={{ marginTop: "1rem" }}>
      <label>Goal <select value={goal} onChange={event => setGoal(event.target.value)}>{["MUTATION", "PARTITION", "SALE", "LOAN"].map(item => <option key={item}>{item}</option>)}</select></label>
      <label>What if <select value={change} onChange={event => setChange(event.target.value)}>{["ADD_MISSING_HEIR", "RESOLVE_DOCUMENT_CONFLICT", "CLEAR_CHARGE", "COMPLETE_RECORD_CHECKS"].map(item => <option key={item} value={item}>{item.replaceAll("_", " ").toLowerCase()}</option>)}</select></label>
      <Button disabled={working} onClick={() => void compare()}>{working ? "Calculating…" : "Compare scenarios"}</Button>
      <label className="check"><input type="checkbox" checked={clearCharge} onChange={event => setClearCharge(event.target.checked)} /> Also assume charge discharged</label>
    </div>
    {error && <p className="notice notice-bad" role="alert">{error}</p>}
    {comparison && <div className="grid" aria-live="polite">
      {([["Current case", comparison.before], ["Hypothetical change", comparison.after]] as const).map(([label, result]) => <div className="tile" key={label}>
        <h3>{label}</h3><strong>{result.steps.length} steps to review</strong>
        <div className="bar" role="img" aria-label={result.steps.length + " steps to review"}><i style={{ width: Math.min(100, result.steps.length * 15) + "%" }} /></div>
        <p>{result.status === "NO_MODELLED_BLOCK" ? "No modelled blocker found" : "Review needed"}</p>
        <ol>{result.steps.map((step: any, i: number) => <li key={step.code + i}>{step.action} <small>({step.evidence.join(", ")})</small></li>)}</ol>
        <p className="muted">These reviews can proceed in parallel. Final independent review depends on completing all listed steps.</p>
      </div>)}
    </div>}
    <p className="muted">The plan is a preparation checklist. Confirm all findings against current official records and qualified reviewers.</p>
  </Card>;
}

function Figure({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const { t } = useText();
  return <div className={"tile" + (big ? " tile-big" : "")}><span className="muted">{t(label)}</span><strong>{value}</strong></div>;
}

/** The parcel drawn to scale: what is productive, what is kharab, and where the two records disagree. */
function Plot({ r }: { r: any }) {
  const { t } = useText();
  const total = Math.max(r.rtcAcres, r.akarbandAcres, 0.001);
  const parts = [
    ["netArea", Math.max(0, r.legalGrossAcres - r.kharabAAcres - r.kharabBAcres), "#f0cb5c"],
    ["kharabA", r.kharabAAcres, "#c8854f"], ["kharabB", r.kharabBAcres, "#d0553a"], ["mismatchStrip", Math.abs(r.rtcAcres - r.akarbandAcres), "#57bcc9"],
  ] as const;
  return <div className="stack">
    <div className="plot" role="img" aria-label={t("plotMap")}>{parts.filter(([, size]) => size > 0).map(([name, size, colour]) =>
      <i key={name} style={{ flexGrow: size / total, background: colour }} title={t(name)}><span>{size.toFixed(2)}</span></i>)}</div>
    <div className="row">{parts.map(([name, size, colour]) => <span key={name} className="key"><i style={{ background: colour }} />{t(name)}: {size.toFixed(3)}</span>)}</div>
  </div>;
}

const paperNames = ["deathCertificate", "predeceasedProof", "treeAffidavit", "heirIdsSeen", "signedRtc", "mutationHistory", "motherDeed", "sketch11E", "cersaiSearch", "chargeChecked", "courtSearch", "actualUseSeen", "akarbandTippan", "registrable", "ptclPermission", "minorCourtOrder"];
const stepNames = ["vaVerified", "form12Entered", "form21Notice", "riReport", "tahsildarOrder"];
const defectNames = ["civilSuit", "unregisteredWill", "inamUnregranted", "gomala", "bagairHukum", "tenancyBar", "unsurveyedPaiki", "needsConversion", "boundaryDispute"];
function Ticks({ rows, mh }: { rows: { code: string; done: boolean; office: string }[]; mh?: boolean }) {
  const { t } = useText();
  const name = (code: string) => mh && t("mh_" + code) !== "mh_" + code ? t("mh_" + code) : t(code);
  return <ul className="ticks">{rows.map(row => <li key={row.code} className={row.done ? "yes" : "no"}><span aria-hidden="true">{row.done ? "✓" : "○"}</span>{name(row.code)}<small>{name(row.office)}</small></li>)}</ul>;
}

/** What the offices and a bank's advocate will ask for, and what would stop the file outright. */
function Readiness({ data, write, busy, edit }: { data: View; write: (path: string, body: unknown) => Promise<unknown>; busy: boolean; edit: boolean }) {
  const { t } = useText();
  const all = [...data.checklist.papers, ...data.checklist.office];
  const done = all.filter((row: { done: boolean }) => row.done).length;
  return <Card title={t("filingTitle")} tone={data.exceptions.some((fault: { blocks: boolean }) => fault.blocks) || data.treeMismatch ? "bad" : undefined}
    actions={<Badge tone={done === all.length ? "ok" : "warn"}>{done}/{all.length}</Badge>}>
    {data.treeMismatch && <p className="blocked" role="alert">{t("FAMILY_TREE_MISMATCH")}</p>}
    {data.exceptions.length > 0 && <div className="row">{data.exceptions.map((fault: { code: string; blocks: boolean }) => <Badge key={fault.code} tone={fault.blocks ? "bad" : "warn"}>{t(fault.code)}</Badge>)}</div>}
    <div className="grid"><div><h3>{t("papersTitle")}</h3><Ticks rows={data.checklist.papers} mh={data.jurisdiction.state === "MH"} /></div><div><h3>{t("officeTitle")}</h3><Ticks rows={data.checklist.office} mh={data.jurisdiction.state === "MH"} /></div></div>
    <p className="notice">{t("mutationNote")}</p>
    {([["sinceForm21", data.elapsed.form21], ["sinceOrder", data.elapsed.order]] as const).map(([label, days]) => days !== null && <p key={label} className="notice notice-warn">{t(label)}: <strong>{days}</strong>. {t("confirmLastDate")}</p>)}
    {edit && <details><summary>{t("updateFiling")}</summary><Form busy={busy} submit="save" onSubmit={values => write("/filing", {
      ...Object.fromEntries([...paperNames, ...stepNames, ...defectNames].map(name => [name, values[name] === "on"])),
      ...(values.treeAttestationNo ? { treeAttestationNo: values.treeAttestationNo } : {}), ...(values.treeMembers ? { treeMembers: Number(values.treeMembers) } : {}),
      ...(values.ecYears ? { ecYears: Number(values.ecYears) } : {}),
      ...(values.earlierSketches ? { earlierSketches: Number(values.earlierSketches) } : {}),
      ...(values.bankReply ? { bankReply: values.bankReply } : {}), ...(values.bankNote ? { bankNote: values.bankNote } : {}),
      ...(values.form21Date ? { form21Date: values.form21Date } : {}), ...(values.orderDate ? { orderDate: values.orderDate } : {}) })}>
      <Field label="treeAttestationNo"><input name="treeAttestationNo" maxLength={40} defaultValue={data.filing.treeAttestationNo} /></Field>
      <Field label="treeMembers"><input name="treeMembers" type="number" min={1} max={100} defaultValue={data.filing.treeMembers} /></Field>
      <Field label="ecYears"><input name="ecYears" type="number" min={0} max={60} defaultValue={data.filing.ecYears} /></Field>
      <Field label="earlierSketches"><input name="earlierSketches" type="number" min={0} max={50} defaultValue={data.filing.earlierSketches} /></Field>
      <Field label="bankReply"><select name="bankReply" defaultValue={data.filing.bankReply ?? ""}><option value="">—</option>{["BANK_ACCEPTED", "BANK_ASKED_MORE", "BANK_REFUSED"].map(code => <option key={code} value={code}>{t(code)}</option>)}</select></Field>
      <Field label="bankNote"><input name="bankNote" maxLength={200} defaultValue={data.filing.bankNote} /></Field>
      <Field label="form21Date"><input name="form21Date" type="date" defaultValue={data.filing.form21Date} /></Field>
      <Field label="orderDate"><input name="orderDate" type="date" defaultValue={data.filing.orderDate} /></Field>
      {([["papersTitle", paperNames], ["officeTitle", stepNames], ["defectsTitle", defectNames]] as const).map(([title, names]) =>
        <fieldset key={title}><legend>{t(title)}</legend>{names.map(name => <Check key={name} name={name} label={name} defaultChecked={data.filing[name]} />)}</fieldset>)}
    </Form></details>}
  </Card>;
}

/** Who answered, and how sure the desk can be. */
function Assurance({ heirs }: { heirs: { token: string; assurance: string }[] }) {
  const { t } = useText();
  return <Card title={t("assuranceTitle")}><p className="muted">{t("LIMIT_PHONE")}</p>
    <div className="row">{heirs.map(heir => <Badge key={heir.token} tone={heir.assurance === "VISIT_TWO_STAFF" ? "ok" : heir.assurance === "PHONE_ONLY" ? "warn" : "bad"}>{heir.token}: {t(heir.assurance)}</Badge>)}</div></Card>;
}

const saleRows = [0, 1, 2, 3, 4];

export function LandTab({ kase }: { kase: Case }) {
  const { t, lang } = useText();
  const { view, write } = useView(kase);
  const toast = useContext(ToastContext);
  const [pin, setPin] = useState<{ lat: number; lng: number; accuracyMeters: number }>();
  const [registry, setRegistry] = useState("");
  const [state, setState] = useState("");
  const neo = useSave();
  const doers = useDoers(kase, view.reload);
  const [graphed, setGraphed] = useState<{ people: number; throughDeceased: string[] }>();
  const data = view.data;
  if (!data) return <State loading={view.loading} error={view.error} />;
  const spatial = data.spatial, profile = data.profile, result = data.result, rec = data.reconciliation, edit = is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER");
  const record = registry || profile.landRegistryType;
  const mh = data.jurisdiction.state === "MH";
  const areOf = (given: { acres: number; guntas: number; annas: number }) => (given.acres * 40 + given.guntas + given.annas / 16) * 1.011714;
  const extent = (name: string, given?: { acres: number; guntas: number; annas: number }) => mh ? <fieldset><legend>{t(name)}</legend>
    <Field label="hectare"><input name={name + "_hectare"} type="number" min={0} max={4000} defaultValue={given ? Math.floor(areOf(given) / 100) : ""} required /></Field>
    <Field label="are"><input name={name + "_are"} type="number" min={0} max={99.99} step="0.01" defaultValue={given ? +(areOf(given) % 100).toFixed(2) : ""} required /></Field></fieldset>
  : <fieldset><legend>{t(name)}</legend>
    {(["acres", "guntas", "annas"] as const).map(part => <Field key={part} label={part}><input name={name + "_" + part} type="number" min={0} max={part === "acres" ? 10000 : part === "guntas" ? 39 : 15} defaultValue={given?.[part] ?? 0} required /></Field>)}</fieldset>;
  return <div className="stack">
    {data.evidenceLoop && <Card title="Evidence changes and history" tone={data.evidenceLoop.impact?.alerts.length ? "warn" : undefined}>
      <p>{data.evidenceLoop.baselineAt ? "Evidence recorded " + data.evidenceLoop.baselineAt : "Record a baseline to track subsequent evidence changes."}</p>
      <ul aria-live="polite">{data.evidenceLoop.impact?.alerts.map((alert: any) => <li key={alert.id}><strong>{alert.conclusionId}</strong> · {alert.message} · {alert.changedEvidence.join(", ")}</li>)}</ul>
      <Button disabled={kase.busy} onClick={() => void write("/evidence-baseline")}>Record current evidence baseline</Button>
      <details><summary>Historical evidence snapshots</summary><ol>{data.evidenceLoop.history.map((item: any) => <li key={item.id}>Version {item.version} · {item.at}</li>)}</ol></details>
    </Card>}
    {data.digitalTwin && <TwinPanel kase={kase} twin={data.digitalTwin} closureReview={data.closureReview} collectiveCaseAlerts={data.collectiveCaseAlerts} evidenceLoop={data.evidenceLoop} state={data.jurisdiction?.state ?? "KA"} valuationRange={data.valuationRange} cultivation={data.cultivation ?? []} onRefresh={view.reload} />}
    <Card title={t("nextTitle")} tone="ok"><ol>{data.next.map((code: string) => <li key={code} className="row between"><span>{t(code)}</span>{doers(code)}</li>)}</ol>
      {is("OPERATOR", "REVIEWER", "CENTRAL_REVIEWER") && <Button disabled={kase.busy} onClick={async () => { await write("/agents", { agent: "case_planner" }); location.hash = "#/case/" + kase.id + "/assist"; }}><Icon name="assist" />{t("runAgents")}</Button>}<p className="muted">{t("nextNote")}</p>
      <Button kind="quiet" onClick={() => {
        // A file for a lender's system: parcel, extent, figures and counts. No name or number is in the view to begin with.
        const out = { ulpin: profile.ulpin ?? null, fruitsFarmerId: profile.fruitsFarmerId ?? null, parcel: data.parcel, extent: rec, figures: result?.hardBlock || !data.complete ? null : result, heirs: data.heirs, exceptions: data.exceptions, checkedAt: data.checkedAt, disclaimer: data.disclaimer };
        const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" })); link.download = "lira-lender.json"; link.click(); URL.revokeObjectURL(link.href);
      }}>{t("lenderFile")}</Button>
      <Button kind="quiet" onClick={() => {
        // The same family as a graph, tokens only, ready to paste into Neo4j.
        const nodes = kase.people.map((person: any) => "CREATE (" + person.displayToken + ":Person {token:'" + person.displayToken + "', name:'" + person.displayToken + "', kin:'" + person.relation.kin + "', alive:'" + person.alive + "'})");
        const links = kase.people.map((person: any) => { const parent: any = kase.people.find((other: any) => other.id === person.branchOf); return "CREATE (" + person.displayToken + ")-[:" + (parent ? "CHILD_OF]->(" + parent.displayToken : "HEIR_OF]->(deceased") + ")"; });
        const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([["CREATE (deceased:Person {token:'DECEASED', name:'DECEASED'})", ...nodes, ...links].join("\n") + ";"], { type: "text/plain" })); link.download = "lira-family.cypher"; link.click(); URL.revokeObjectURL(link.href);
      }}>{t("familyGraph")}</Button>
      <Button disabled={neo.busy} onClick={async () => { const done = await neo.save<{ people: number; throughDeceased: string[] }>(kase.base + "/graph", {}); if (done) setGraphed(done); }}>{t("sendGraph")}</Button>
      {graphed && <p className="notice notice-ok" role="status">{t("graphSent")}: {graphed.people}. {graphed.throughDeceased.length > 0 && <>{t("throughDeceased")}: <strong>{graphed.throughDeceased.join(", ")}</strong></>}</p>}</Card>
    <Card title={t("lawTitle") + ": " + data.jurisdiction.name} tone={data.jurisdiction.needsAdvocate ? "warn" : "ok"}>
      <p><strong>{t(data.jurisdiction.law)}</strong></p>{data.jurisdiction.notes.length > 0 && <ul className="warns">{data.jurisdiction.notes.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>}
      {data.jurisdiction.needsAdvocate && <p className="notice notice-warn">{t("lawAdvocate")}</p>}
      {data.jurisdiction.recordName && <p>{t("recordCalled")}: <strong>{data.jurisdiction.recordName}</strong></p>}
      {data.digipin && <p>DIGIPIN: <code>{data.digipin}</code></p>}</Card>
    {/* The government's own page, opened in a new tab. Nothing is fetched into LiRA: staff read it and type what they saw. */}
    <Card title={t("bhoomiTitle")} actions={<a className="btn" href={mh ? "https://bhulekh.mahabhumi.gov.in/" : "https://landrecords.karnataka.gov.in/Service2/"} target="_blank" rel="noreferrer">{t(mh ? "mahaOpen" : "bhoomiOpen")} ↗</a>}>
      {data.parcel && <div className="row">{["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Badge key={name}>{t(name)}: {data.parcel[name]}</Badge>)}</div>}
      <p className="muted">{t("bhoomiNote")}</p>
    </Card>
    <Readiness data={data} write={write} busy={kase.busy} edit={edit} />
    <Assurance heirs={data.heirs} />
    {rec && <Card title={t("plotMap")} actions={<Badge tone={rec.recommendedSurveyRoute === "NONE" ? "ok" : "warn"}>{t(rec.recommendedSurveyRoute === "NONE" ? "NONE_ROUTE" : rec.recommendedSurveyRoute)}</Badge>}>
      <p className="notice">{t("plotIllustration")}</p>
      <Land className="night parcel3d" nodes={[]} center="" onSelect={() => undefined} parcel={(() => {
        const total = Math.max(rec.rtcAcres, rec.akarbandAcres, 0.001);
        return [[rec.legalGrossAcres - rec.kharabAAcres - rec.kharabBAcres, 0xf0cb5c], [rec.kharabAAcres, 0xc8854f], [rec.kharabBAcres, 0xd0553a], [Math.abs(rec.rtcAcres - rec.akarbandAcres), 0x57bcc9]]
          .filter(([size]) => size! > 0).map(([size, colour]) => ({ share: size! / total, colour: colour! }));
      })()} />
      <Plot r={rec} />
      <div className="tiles" style={{ marginTop: "1rem" }}>
        <Figure label="legalGrossAcres" value={String(rec.legalGrossAcres)} /><Figure label="effectiveProductiveAcres" value={String(rec.effectiveProductiveAcres)} />
        <Figure label="extentMismatch" value={(rec.extentMismatchPct * 100).toFixed(1) + "%"} />
      </div>
      {rec.flags.map((code: string) => <p key={code} className="notice notice-bad">{t(code)}</p>)}
    </Card>}

    <Card title={t("readinessPrice")} tone={result?.hardBlock ? "bad" : undefined}>
      {data.valuationAbstention && <p className="notice notice-warn" role="status">{t(data.valuationAbstention)}</p>}
      {result?.hardBlock && <p className="blocked" role="alert">{t("hardBlocked")}</p>}
      {result?.capped && <p className="notice notice-warn">{t("appraiserCapped")}</p>}
      {result && !result.hardBlock && !data.complete && <p className="notice notice-warn">{t("notForLender")}</p>}
      {result && !result.hardBlock && <div className="stack">
        <p className="notice notice-warn">{t("valuationHeuristic")}</p>
        <div className="range" role="img" aria-label={t("adjusted")}>
          {([["distress", result.distressLowInr, "#e0764f"], ["realizable", result.realizableMidInr, "#f0cb5c"], ["adjusted", result.adjustedHighInr, "#57bcc9"]] as const).map(([name, value, colour]) =>
            <div key={name}><i style={{ width: Math.max(4, result.adjustedHighInr ? value / result.adjustedHighInr * 100 : 0) + "%", background: colour }} /><span>{t(name)}</span><strong>{rupees(value)}</strong></div>)}
        </div>
        <div className="tiles">
          <Figure label="guidanceFloor" value={rupees(result.guidanceFloorInr)} /><Figure label="equity" value={rupees(result.netRealizableEquityInr)} />
          <div className="tile"><span className="muted">{t("confidence")}</span><strong>{t(result.confidenceBand)}</strong></div>
        </div>
        {Object.keys(result.haircuts).length > 0 && <div className="row"><strong>{t("defects")}:</strong>{Object.entries(result.haircuts).map(([name, part]) => <Badge key={name} tone="bad">{t(name)} −{Math.round(Number(part) * 100)}%</Badge>)}</div>}
      </div>}
      {result && <><p><strong>{result.lenderVerdict}</strong></p><h3>{t("rails")}</h3><ul>{result.creditRailRecommendations.map((line: string) => <li key={line}>{line}</li>)}</ul></>}
      <ul className="warns">{data.priceWarnings.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>
      {data.transferCost && <p>{t("transferCost")}: <strong>{rupees(data.transferCost.inr)}</strong> ({data.transferCost.percent}%)</p>}
      <p className="notice">{t("checkKaveri")}</p>
      {data.evidence && <div className="stack"><p><strong>{t("salesUsed")}: {data.evidence.used}</strong>{data.evidence.ignored > 0 && <> · {t("salesIgnored")}: {data.evidence.ignored}</>}
        {data.evidence.medianPerAcreInr !== null && <> · {t("middlePrice")}: {rupees(data.evidence.medianPerAcreInr)}</>}{data.evidence.from && <> · {data.evidence.from} – {data.evidence.to}</>}</p>
        {data.evidence.scattered && <p className="notice notice-warn">{t("salesScattered")}</p>}
        {Object.entries(data.evidence.excludedReasons ?? {}).map(([reason, count]) => <p key={reason} className="muted">{t(reason)}: {String(count)}</p>)}
        {data.price.sales?.map((sale: any, i: number) => <p key={i} className="muted">{sale.deedRef} · {sale.date} · {sale.acres} {t("acresWord")} {sale.guntas} {t("guntas")} · {rupees(sale.priceInr)} · {sale.village ?? "—"} · {sale.landClass ? t(sale.landClass) : "—"} · {sale.source ?? "—"} · {t(data.evidence.decisions?.[i]?.reason ?? "SALE_INCLUDED")}{sale.related && <> · {t("familySale")}</>}</p>)}</div>}
      {is("OPERATOR", "REVIEWER") && <Form busy={kase.busy} submit="workOut" onSubmit={values => write("/price", { guidancePerAcreInr: Number(values.guidancePerAcreInr), guidanceSource: values.guidanceSource,
        sales: saleRows.flatMap(i => values["deed" + i] ? [{ deedRef: values["deed" + i], date: values["date" + i] ?? "", acres: Number(values["acres" + i] ?? 0), guntas: Number(values["guntas" + i] ?? 0),
          priceInr: Number(values["paid" + i] ?? 0), related: values["related" + i] === "on", ...(values["saleVillage" + i] ? { village: values["saleVillage" + i] } : {}), ...(values["saleClass" + i] ? { landClass: values["saleClass" + i] } : {}), ...(values["saleSource" + i] ? { source: values["saleSource" + i] } : {}) }] : []) })}>
        <Field label="guidancePerAcreInr"><input name="guidancePerAcreInr" type="number" min={1} required defaultValue={data.price?.guidancePerAcreInr} /></Field>
        <Field label="guidanceSource"><input name="guidanceSource" maxLength={160} required defaultValue={data.price?.guidanceSource} /></Field>
        {saleRows.map(i => { const sale = data.price?.sales?.[i]; return <fieldset key={i}><legend>{t("saleNearby")} {i + 1}</legend>
          <Field label="deedNumber"><input name={"deed" + i} maxLength={40} defaultValue={sale?.deedRef} /></Field><Field label="saleDate"><input name={"date" + i} type="date" defaultValue={sale?.date} /></Field>
          <Field label="acres"><input name={"acres" + i} type="number" min={0} max={10000} defaultValue={sale?.acres} /></Field><Field label="guntas"><input name={"guntas" + i} type="number" min={0} max={39} defaultValue={sale?.guntas} /></Field>
          <Field label="saleVillage"><input name={"saleVillage" + i} maxLength={60} defaultValue={sale?.village} /></Field><Field label="saleClass"><select name={"saleClass" + i} defaultValue={sale?.landClass ?? ""}><option value="">—</option>{["DRY", "WET", "GARDEN"].map(value => <option key={value} value={value}>{t(value)}</option>)}</select></Field>
          <Field label="saleSource"><input name={"saleSource" + i} maxLength={160} defaultValue={sale?.source} /></Field>
          <Field label="amountPaid"><input name={"paid" + i} type="number" min={1} defaultValue={sale?.priceInr} /></Field><Check name={"related" + i} label="familySale" defaultChecked={sale?.related} /></fieldset>; })}
      </Form>}
      {data.price && !data.price.approvedBy && <p className="notice notice-warn">{t("awaitingSecondRate")}</p>}
      {data.price && (!data.price.approvedBy || !data.price.salesReviewedBy) && is("REVIEWER", "CENTRAL_REVIEWER") && <Form busy={kase.busy} submit="confirmRate" onSubmit={values => write("/price/approve", { guidancePerAcreInr: Number(values.rateRead), salesReviewed: values.salesReviewed === "on" })}>
        <Field label="rateRead"><input name="rateRead" type="number" min={1} required /></Field>
        <Check name="salesReviewed" label="salesReviewConfirm" />
      </Form>}
      <p className="muted">{t("notPrice")}</p>
    </Card>

    <Card title={t("buyoutTitle")}><p>{t("buyoutReview")}</p></Card>

    {edit && <Card title={t("survey")}><Form busy={kase.busy} submit="saveLand" onSubmit={values => {
      const part = (name: string) => mh ? fromHectare(Number(values[name + "_hectare"] ?? 0), Number(values[name + "_are"] ?? 0))
        : ({ acres: Number(values[name + "_acres"] ?? 0), guntas: Number(values[name + "_guntas"] ?? 0), annas: Number(values[name + "_annas"] ?? 0) });
      const ids = ["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"];
      return write("/spatial", { rtcGross: part("rtc"), akarbandGross: part("akarband"), ...numbers(["kharabAGuntas", "kharabBGuntas", "col11EncumbranceInr"], values),
        ...flagsOf(["hissaDemarcated", "multiOwner", "ptclGrantFlag", "col12CultivatorMismatch"], values), soilClass: values.soilClass, irrigation: values.irrigation, roadAccess: values.roadAccess,
        ...(record === "ESWATHU_GP" ? { eswathuForm: values.eswathuForm } : {}), ...(pin ? { dishaankGpsPin: pin } : {}),
        ...(ids.every(name => values[name]) ? { parcel: Object.fromEntries(ids.map(name => [name, values[name]])) } : {}) });
    }}>
      {extent("rtc", spatial?.rtcGross)}{extent("akarband", spatial?.akarbandGross)}
      {(["kharabAGuntas", "kharabBGuntas", "col11EncumbranceInr"] as const).map(name => <Field key={name} label={name}><input name={name} type="number" min={0} defaultValue={spatial?.[name] ?? 0} required /></Field>)}
      <Field label="soilClass"><Select name="soilClass" options={["DRY", "WET", "GARDEN"]} /></Field>
      <Field label="irrigation"><Select name="irrigation" options={["RAINFED", "BOREWELL", "TANK", "CANAL_PERENNIAL"]} /></Field>
      <Field label="roadAccess"><Select name="roadAccess" options={["VILLAGE_TAR", "CART_TRACK", "SH", "NH", "LANDLOCKED"]} /></Field>
      {record === "ESWATHU_GP" && <Field label="eswathuForm"><Select name="eswathuForm" options={["FORM_9_11A", "FORM_11B"]} /></Field>}
      <Check name="hissaDemarcated" label="hissaDemarcated" defaultChecked={spatial?.hissaDemarcated ?? true} /><Check name="multiOwner" label="multiOwner" defaultChecked={spatial?.multiOwner} />
      <Check name="ptclGrantFlag" label="ptclGrantFlag" defaultChecked={spatial?.ptclGrantFlag} /><Check name="col12CultivatorMismatch" label="col12CultivatorMismatch" defaultChecked={spatial?.col12CultivatorMismatch} />
      <fieldset><legend>{t("parcelId")}</legend>{["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Field key={name} label={name}><input name={name} maxLength={60} defaultValue={spatial?.parcel?.[name]} /></Field>)}</fieldset>
      <Button kind="quiet" onClick={() => navigator.geolocation?.getCurrentPosition(at => { setPin({ lat: at.coords.latitude, lng: at.coords.longitude, accuracyMeters: at.coords.accuracy }); toast({ tone: "ok", message: t("gpsDone") }); })}>
        <Icon name="public" />{t(pin || spatial?.dishaankGpsPin ? "gpsDone" : "gpsPin")}</Button>
    </Form></Card>}

    <Card title={t("gatesTitle")} tone={data.gates.mediationEligible ? "ok" : "warn"}>
      <p><strong>{t(data.gates.mediationEligible ? "mediationOk" : "mediationNo")}</strong></p>
      <div className="row">{data.gates.mediationBlockReasons.map((code: string) => <Badge key={code} tone="bad">{t(code)}</Badge>)}</div>
      <ul>{data.gates.warnings.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>
      {edit && <details><summary>{t("landFacts")}</summary><Form busy={kase.busy} submit="save" onSubmit={values => write("/land-profile", { landRegistryType: values.landRegistryType,
        ...(values.ulpin ? { ulpin: values.ulpin } : {}), ...(values.fruitsFarmerId ? { fruitsFarmerId: values.fruitsFarmerId } : {}),
        state: values.state, ...flagsOf(["scheduledTribe", "agricultural", "forgerySuspected", "notarisedRelinquishment", "willShareOverOneThird", "deceasedUnmutated"], values) })}>
        <Field label="landRegistryType"><Select name="landRegistryType" options={(state || profile.state || "KA") === "KA" ? ["BHOOMI_RTC", "ESWATHU_GP", "EAASTHI_URBAN"] : ["STATE_ROR"]} value={(state || profile.state || "KA") === "KA" ? (record === "STATE_ROR" ? "BHOOMI_RTC" : record) : "STATE_ROR"} onChange={setRegistry} /></Field>
        <Field label="stateName"><Select name="state" options={stateCodes} value={state || profile.state || "KA"} onChange={setState} label={code => stateName(code as StateCode)} /></Field>
        <div className="notice notice-warn">{lang === "en" ? "Preliminary records to ask about; local review is required and no registry is connected:" : "ಪ್ರಾಥಮಿಕ ದಾಖಲೆಗಳು; ಸ್ಥಳೀಯ ಪರಿಶೀಲನೆ ಅಗತ್ಯ, ಯಾವುದೇ ನೋಂದಣಿ ವ್ಯವಸ್ಥೆ ಸಂಪರ್ಕಗೊಂಡಿಲ್ಲ:"} {stateWorkflow((state || profile.state || "KA") as StateCode).records.join(" · ")}</div>
        <Field label="ulpin"><input name="ulpin" pattern="[A-Za-z0-9]{14}" defaultValue={profile.ulpin} /></Field>
        {(state || profile.state || "KA") === "KA" && <Field label="fruitsFarmerId"><input name="fruitsFarmerId" maxLength={30} defaultValue={profile.fruitsFarmerId} /></Field>}
        {["scheduledTribe", "agricultural", "forgerySuspected", "notarisedRelinquishment", "willShareOverOneThird", "deceasedUnmutated"].map(name => <Check key={name} name={name} label={name} defaultChecked={profile[name]} />)}
      </Form></details>}
    </Card>
    <PartitionCard kase={kase} data={data} write={write} />
    {data.statePreparation && <StatePreparation kase={kase} preparation={data.statePreparation} reload={view.reload} />}
    <DisputeCard kase={kase} data={data} write={write} />
    <Holds kase={kase} data={data} write={write} />
  </div>;
}

function Holds({ data, write, kase }: { data: View; write: (path: string) => Promise<unknown>; kase: Case }) {
  const { t } = useText();
  if (!data.holds.length) return null;
  return <Card title={t("holdsTitle")} tone="bad">{data.holds.map((hold: any) => <div key={hold.id} className="row between">
    <span>{t(hold.code)}</span>{hold.expiresAt && !hold.releasedAt && is("CENTRAL_REVIEWER", "SAFETY_LEAD") && <Button kind="quiet" disabled={kase.busy} onClick={() => void write("/holds/" + hold.id + "/keep")}>{t("keepHold")}</Button>}{hold.releasedAt ? <Badge tone="ok">{t("released")}</Badge> : is("CENTRAL_REVIEWER", "SAFETY_LEAD") ? <Button kind="quiet" disabled={kase.busy} onClick={() => void write("/holds/" + hold.id + "/release")}>{t("release")}</Button> : <Badge tone="bad">{t("HOLD")}</Badge>}
  </div>)}</Card>;
}

/** Draw black boxes on the picture before anything is sent: the unmasked image stays in this browser tab. */
type CaptureDigest = { sha256: string; selectedAt: string };
function Masker({ onReady, onCapture }: { onReady: (image: { base64: string; mime: string } | null) => void; onCapture: (capture: CaptureDigest | null) => void }) {
  const { t, lang } = useText();
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLImageElement | null>(null);
  const cropStart = useRef<readonly [number, number] | null>(null);
  const captureRevision = useRef(0);
  const [cropMode, setCropMode] = useState(false);
  const [crop, setCrop] = useState("");
  const [boxes, setBoxes] = useState<number[][]>([]);
  const [drawing, setDrawing] = useState<number[]>();
  const [loaded, setLoaded] = useState(false);
  const paint = (all: number[][]) => {
    const image = picture.current, view = canvas.current;
    if (!image || !view) return;
    const g = view.getContext("2d")!;
    g.drawImage(image, 0, 0, view.width, view.height);
    g.fillStyle = "#000000";
    for (const [x, y, w, h] of all) g.fillRect(x!, y!, w!, h!);
  };
  const at = (event: Press<HTMLCanvasElement>) => {
    const view = canvas.current!, box = view.getBoundingClientRect();
    return [(event.clientX - box.left) * view.width / box.width, (event.clientY - box.top) * view.height / box.height] as const;
  };
  useEffect(() => {
    paint(drawing ? [...boxes, drawing] : boxes);
    if (loaded && !drawing) onReady({ base64: canvas.current!.toDataURL("image/jpeg", 0.85).split(",")[1]!, mime: "image/jpeg" });
  }, [boxes, drawing, loaded]); // eslint-disable-line react-hooks/exhaustive-deps -- repaint follows the boxes.
  return <div className="stack">
    <Field label="chooseImage"><input type="file" accept="image/png,image/jpeg" capture="environment" onChange={event => {
      const file = event.target.files?.[0];
      const revision = ++captureRevision.current;
      setLoaded(false); setBoxes([]); setCrop(""); setCropMode(false); cropStart.current = null; onReady(null);
      onCapture(null);
      if (!file) return;
      const selectedAt = new Date().toISOString();
      void file.arrayBuffer().then(bytes => crypto.subtle.digest("SHA-256", bytes)).then(digest => {
        if (revision === captureRevision.current) onCapture({ sha256: Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join(""), selectedAt });
      }).catch(() => { if (revision === captureRevision.current) onCapture(null); });
      const reader = new FileReader();
      reader.onload = () => {
        if (revision !== captureRevision.current) return;
        const image = new Image();
        image.onload = () => {
          if (revision !== captureRevision.current) return;
          const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
          picture.current = image;
          canvas.current!.width = Math.round(image.width * scale); canvas.current!.height = Math.round(image.height * scale);
          setLoaded(true); setBoxes([]);
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    }} /></Field>
    <p className="notice notice-warn">{t("maskHelp")}</p>
    {loaded && <div className="row"><Button kind="quiet" onClick={() => { setCropMode(!cropMode); setCrop(""); }}>{cropMode ? (lang === "en" ? "Return to masking" : "ಮರೆಮಾಡುವಿಕೆಗೆ ಹಿಂತಿರುಗಿ") : (lang === "en" ? "Inspect a magnified area" : "ಹಿಗ್ಗಿಸಿದ ಭಾಗ ಪರಿಶೀಲಿಸಿ")}</Button><span>{cropMode ? (lang === "en" ? "Drag over an area to inspect the masked image." : "ಮರೆಮಾಡಿದ ಚಿತ್ರದ ಭಾಗವನ್ನು ಎಳೆದು ಪರಿಶೀಲಿಸಿ.") : ""}</span></div>}
    <canvas ref={canvas} className="masker" hidden={!loaded}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); const [x, y] = at(event); if (cropMode) cropStart.current = [x, y]; else setDrawing([x, y, 0, 0]); }}
      onPointerMove={event => { if (cropMode || !drawing) return; const [x, y] = at(event); setDrawing([drawing[0]!, drawing[1]!, x - drawing[0]!, y - drawing[1]!]); }}
      onPointerUp={event => { if (cropMode && cropStart.current) { const rect = boundedCrop(cropStart.current, at(event), event.currentTarget.width, event.currentTarget.height); cropStart.current = null; if (rect) { const out = document.createElement("canvas"); out.width = rect.width; out.height = rect.height; out.getContext("2d")!.drawImage(event.currentTarget, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height); setCrop(out.toDataURL("image/png")); } } else if (drawing) { if (Math.abs(drawing[2]!) > 4 && Math.abs(drawing[3]!) > 4) { setBoxes([...boxes, drawing]); setCrop(""); } setDrawing(undefined); } }} />
    {crop && <div><p>{lang === "en" ? "Selected area of the masked image · preview only" : "ಮರೆಮಾಡಿದ ಚಿತ್ರದ ಆಯ್ದ ಭಾಗ · ಮುನ್ನೋಟ ಮಾತ್ರ"}</p><img src={crop} alt={lang === "en" ? "Magnified selection" : "ಹಿಗ್ಗಿಸಿದ ಆಯ್ಕೆ"} style={{ maxWidth: "100%", width: "min(100%, 640px)", imageRendering: "auto" }} /></div>}
    {boxes.length > 0 && <Button kind="quiet" onClick={() => { setBoxes(boxes.slice(0, -1)); setCrop(""); }}>{t("undo")}</Button>}
  </div>;
}

export function RecordsTab({ kase }: { kase: Case }) {
  const { t, lang } = useText();
  const toast = useContext(ToastContext);
  const { view, write } = useView(kase);
  const { save, busy } = useSave();
  const [image, setImage] = useState<{ base64: string; mime: string } | null>(null);
  const [capture, setCapture] = useState<CaptureDigest | null>(null);
  const [masked, setMasked] = useState(false);
  const [sourceReviewed, setSourceReviewed] = useState(false);
  const [enhanceFadedScan, setEnhanceFadedScan] = useState(false);
  const imageRevision = useRef(0);
  const [read, setRead] = useState<{ provider: string; text: string; sha256: string }>();
  const [docType, setDocType] = useState("RATION_CARD");
  if (!view.data) return <State loading={view.loading} error={view.error} />;
  return <div className="stack">
    {is("OPERATOR", "REVIEWER") && <Card title={t("scanTitle")}><div className="stack">
      <Field label="docType"><Select options={["RATION_CARD", "DEATH_CERT", "RTC_PAHANI", "AKARBAND", "ENCUMBRANCE_CERT", "VAMSHAVRUKSHA", "ESWATHU_FORM9_11B", "MASKED_ID", "OTHER"]} value={docType} onChange={next => { setDocType(next); setSourceReviewed(false); }} /></Field>
      <Masker onCapture={setCapture} onReady={next => { imageRevision.current++; setImage(next); setMasked(false); setSourceReviewed(false); setRead(undefined); }} />
      {capture && <p className="muted">{lang === "en" ? "Original selected file SHA-256 (computed in this browser; not independently verified): " : "ಆಯ್ದ ಮೂಲ ಕಡತದ SHA-256 (ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಲೆಕ್ಕಿಸಲಾಗಿದೆ; ಸ್ವತಂತ್ರ ಪರಿಶೀಲನೆ ಆಗಿಲ್ಲ): "}<code style={{ overflowWrap: "anywhere" }}>{capture.sha256}</code></p>}
      <label className="check"><input type="checkbox" checked={masked} onChange={event => { setMasked(event.target.checked); if (!event.target.checked) { imageRevision.current++; setRead(undefined); setSourceReviewed(false); } }} /><span>{t("maskedConfirm")}</span></label>
      {!kase.offlineDrafts && <label className="check"><input type="checkbox" checked={enhanceFadedScan} onChange={event => {
        setEnhanceFadedScan(event.target.checked); imageRevision.current++; setRead(undefined); setSourceReviewed(false);
      }} /><span>{lang === "en" ? "Enhance faded ink and shadows before reading" : "ಓದುವ ಮೊದಲು ಮಸುಕಾದ ಶಾಯಿ ಮತ್ತು ನೆರಳನ್ನು ಸುಧಾರಿಸಿ"}</span></label>}
      <Button disabled={!image || !masked || busy} onClick={async () => {
        const revision = imageRevision.current;
        try {
          const result = kase.offlineDrafts
            ? { provider: "TYPED_BY_STAFF", text: "", sha256: Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(atob(image!.base64), char => char.charCodeAt(0)))), byte => byte.toString(16).padStart(2, "0")).join("") }
            : await save<{ provider: string; text: string; sha256: string }>(kase.base + "/documents/ocr", { ...image, enhanceFadedScan });
          if (revision === imageRevision.current) { setSourceReviewed(false); setRead(result); }
        } catch { toast({ tone: "bad", message: lang === "en" ? "Could not prepare this image on the device." : "ಈ ಚಿತ್ರವನ್ನು ಸಾಧನದಲ್ಲಿ ಸಿದ್ಧಪಡಿಸಲಾಗಲಿಲ್ಲ." }); }
      }}>{kase.offlineDrafts ? (lang === "en" ? "Prepare manual reading" : "ಕೈಯಾರೆ ಓದು ಸಿದ್ಧಪಡಿಸಿ") : t("readText")}</Button>
      {read && <>
        {read.text ? <pre className="ocr">{read.text}</pre> : <p className="notice">{t("noOcr")}</p>}
        <div onChange={event => { if ((event.target as HTMLElement).dataset.reviewConfirmation !== "true") setSourceReviewed(false); }}><Form busy={kase.busy || !masked || !sourceReviewed} submit="saveRecord" onSubmit={values => { if (!masked || !sourceReviewed) return; return write("/documents", { docType, sha256: read.sha256, ...(capture ? { sourceCapture: capture } : {}), aadhaarMaskingConfirmed: true, sourceReviewConfirmed: true, ocrProvider: read.provider,
          fields: { ...(values.membersOnDocument ? { membersOnDocument: Number(values.membersOnDocument) } : {}), ...(values.unlistedMembers ? { unlistedMembers: Number(values.unlistedMembers) } : {}),
            ...(values.kharabBGuntas ? { kharabBGuntas: Number(values.kharabBGuntas) } : {}), ...(values.col10 ? { col10: values.col10 } : {}),
            ...flagsOf(["col11Liability", "col11CourtStay", "col12Mismatch"], values) } }); }}>
          {(["RATION_CARD", "VAMSHAVRUKSHA", "DEATH_CERT"].includes(docType)) && <><Field label="membersOnDocument"><input name="membersOnDocument" type="number" min={0} /></Field>
            <Field label="unlistedMembers"><input name="unlistedMembers" type="number" min={0} /></Field></>}
          {["RTC_PAHANI", "AKARBAND", "ENCUMBRANCE_CERT"].includes(docType) && <><Field label="kharabBGuntas"><input name="kharabBGuntas" type="number" min={0} /></Field>
            <Field label="col10"><Select name="col10" options={["NONE", "PTCL_GRANT", "DARKHAST"]} /></Field>
            <Check name="col11Liability" label="col11Liability" /><Check name="col11CourtStay" label="col11CourtStay" /><Check name="col12Mismatch" label="col12Mismatch" /></>}
          <label className="check"><input type="checkbox" data-review-confirmation="true" checked={sourceReviewed} onChange={event => setSourceReviewed(event.target.checked)} /><span>{t("ocrSourceReviewConfirm")}</span></label>
        </Form></div>
      </>}
    </div></Card>}
    <Card title={t("differences")}>
      {view.data.documents.length ? view.data.documents.map((doc: any) => <div key={doc.id} className="finding">
        <div className="row between"><strong>{t(doc.docType)}</strong><code>{doc.sha256Hash.slice(0, 16)}</code></div>
        {doc.sourceCapture && <details><summary>{lang === "en" ? "View capture digests" : "ದಾಖಲೆ ಹ್ಯಾಶ್‌ಗಳನ್ನು ನೋಡಿ"}</summary><p>{lang === "en" ? "Masked image SHA-256 (as submitted):" : "ಮರೆಮಾಡಿದ ಚಿತ್ರದ SHA-256 (ಸಲ್ಲಿಸಿದಂತೆ):"} <code style={{ overflowWrap: "anywhere" }}>{doc.sha256Hash}</code></p><p>{lang === "en" ? "Original file SHA-256 (reported by browser; unverified):" : "ಮೂಲ ಕಡತದ SHA-256 (ಬ್ರೌಸರ್ ವರದಿ; ಪರಿಶೀಲಿಸಿಲ್ಲ):"} <code style={{ overflowWrap: "anywhere" }}>{doc.sourceCapture.sha256}</code></p><p>{lang === "en" ? "Browser selection time:" : "ಬ್ರೌಸರ್ ಆಯ್ಕೆ ಸಮಯ:"} {doc.sourceCapture.selectedAt}</p></details>}
        {doc.discrepancyFlags.length ? doc.discrepancyFlags.map((flag: any) => <p key={flag.code} className={"notice notice-" + (flag.severity === "BLOCKER" ? "bad" : "warn")}>{lang === "en" ? flag.summaryEn : flag.summaryKn}</p>) : <p className="muted">{t("noDifferences")}</p>}
      </div>) : <Empty />}
    </Card>
  </div>;
}

function Qr({ value, size = 132 }: { value: string; size?: number }) {
  const [url, setUrl] = useState("");
  useEffect(() => { void QRCode.toDataURL(value, { margin: 1, width: size * 2 }).then(setUrl); }, [value, size]);
  return url ? <img className="qr" src={url} width={size} height={size} alt={value} /> : null;
}

export function MoneyTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const money = useLoad<View>(kase.base + "/money");
  const write = async (path: string, body: unknown = {}) => { const done = await kase.write(path, body); money.reload(); return done; };
  if (!money.data) return <State loading={money.loading} error={money.error} />;
  return <div className="stack">
    <p className="notice">{t("feeNever")}</p>
    <div className="tiles"><Figure label="fundBalance" value={"₹" + money.data.neutralFundBalanceInr} big /></div>
    <Card title={t("feeTitle")}>
      <p>{t("legacyFeeHistory")}</p>
      <div className="grid">{money.data.payments.map((row: any) => <div key={row.id} className="person">
        <div className="row between"><strong>{rupees(row.amountInr)} · {t(row.stage)}</strong><Badge tone={row.status === "VERIFIED" ? "ok" : "warn"}>{t(row.status)}</Badge></div>
        {row.status === "TEST_PAID" && <p className="notice notice-ok" role="status">✓ {t("testDone")} {row.testReference}</p>}
        {row.status === "PENDING" && row.upiDeepLink && <>
          {row.utrReference && <code>{row.utrReference}</code>}
          <Form busy={kase.busy} submit={row.reportedBy ? "confirmUtr" : "reportUtr"} onSubmit={values => write("/payments/confirm", { txId: row.id, utr: values.utr })}>
            <Field label="utr"><input name="utr" pattern="[A-Za-z0-9]{8,40}" required /></Field></Form></>}
      </div>)}</div>
      {money.data.retainerRequired && is("SAFETY_LEAD") && <Button kind="quiet" onClick={() => void write("/payments/neutral-override")}>{t("override")}</Button>}
    </Card>
    <Card title={t("payouts")} actions={is("OPERATOR") && <Button kind="danger" disabled={kase.busy} onClick={() => void write("/fraud-flag")}>{t("flagFraud")}</Button>}>
      {money.data.payouts.length ? money.data.payouts.map((row: any) => <div key={row.id} className="row between">
        <span>{t("base")} {rupees(row.baseVerificationStipendInr)} · {t("bonus")} {rupees(row.qualityBonusInr)} · {t("reward")} {rupees(row.whistleblowerRewardInr)}</span>
        <Badge tone={row.auditStatus === "CLEARED" ? "ok" : "warn"}>{t(row.auditStatus)}</Badge>
        {is("CENTRAL_REVIEWER") && row.auditStatus !== "CLEARED" && <span className="row">
          <Button onClick={() => void write("/payouts/" + row.id + "/audit", { outcome: "CLEARED" })}>{t("clearPay")}</Button>
          <Button kind="danger" onClick={() => void write("/payouts/" + row.id + "/audit", { outcome: "FROZEN_FRAUD_INVESTIGATION" })}>{t("investigate")}</Button></span>}
      </div>) : <Empty />}
    </Card>
  </div>;
}

/** A printable page built from the sealed payload, with the certificate annex and the QR that checks it. */
function Sheet({ sealed, close }: { sealed: any; close: () => void }) {
  const { t, explain, lang } = useText();
  const { payload, hash, certificate } = sealed;
  const link = location.origin + "/#/public/verify/" + hash;
  return createPortal(<div className="sheet" role="dialog" aria-label={t(payload.type)}>
    <div className="row noprint"><Button onClick={() => print()}>{t("print")}</Button><Button kind="quiet" onClick={close}>{t("closeSheet")}</Button></div>
    <p className="banner">{t("PRIVATE_BANNER")}</p>
    {["BANK_COLLATERAL", "DLSA_APPEAL", "ADVOCATE_EXCEPTION"].includes(payload.type) && <p className="banner">{t("ADVOCATE_DRAFT")}</p>}
    <header className="row between"><div><h1>LiRA · {t(payload.type)}</h1><p>{t("caseCode")}: {payload.caseCode} · {t(payload.readiness)}</p></div>
      <figure><Qr value={link} /><figcaption>{t("scanVerify")}</figcaption></figure></header>
    {payload.type === "POSTAL" && <><p lang="kn">{"ಕುಟುಂಬದ ಜಮೀನು ದಾಖಲೆಯ ವಿಚಾರಣೆ ನಿಮಗೆ ಸಂಬಂಧಿಸಿದೆ. ಇದು ಮಾಹಿತಿ ಮಾತ್ರ, ಕಾನೂನು ನೋಟಿಸ್ ಅಲ್ಲ. ಡೆಸ್ಕ್ ಸಂಪರ್ಕಿಸಿ. ಡಿಎಲ್‌ಎಸ್‌ಎಯಿಂದ ಉಚಿತ ಕಾನೂನು ನೆರವು ಲಭ್ಯ."}</p>
      <p lang="en">A family land record inquiry concerns you. This is information only, not a legal notice. Please contact the desk. Free legal aid is available from DLSA.</p><p>{t("receiptNo")}: ____________________</p></>}
    {payload.type !== "POSTAL" && <>
      <h2>{t("heirRows")}</h2><table><tbody>{payload.heirs.map((heir: any) => <tr key={heir.token}><td>{heir.token}</td><td>{t(heir.status)}</td><td>{heir.assurance && t(heir.assurance)}</td></tr>)}</tbody></table>
      {payload.reasons.length > 0 && <><h2>{t("openReasons")}</h2><ul>{payload.reasons.map((reason: string) => <li key={reason}>{explain(reason)}</li>)}</ul></>}
      {payload.exceptions?.length > 0 && <><h2>{t("defectsTitle")}</h2><ul>{payload.exceptions.map((fault: any) => <li key={fault.code}>{t(fault.code)}</li>)}</ul></>}
      {payload.checklist && <><h2>{t("filingTitle")}</h2><Ticks rows={[...payload.checklist.papers, ...payload.checklist.office]} /></>}
      {payload.documents?.length > 0 && <><h2>{t("differences")}</h2><ul>{payload.documents.flatMap((doc: any) => doc.discrepancyFlags.map((flag: any) => <li key={doc.id + flag.code}>{t(doc.docType)}: {lang === "en" ? flag.summaryEn : flag.summaryKn}</li>))}</ul></>}
      {payload.land && <><h2>{t("reconcile")}</h2><p>{t("legalGrossAcres")}: {payload.land.legalGrossAcres} · {t("effectiveProductiveAcres")}: {payload.land.effectiveProductiveAcres} · {t("extentMismatch")}: {(payload.land.extentMismatchPct * 100).toFixed(1)}%</p></>}
      {payload.valuationAbstention && <p>{t(payload.valuationAbstention)}</p>}
      {payload.price && <><h2>{t("readinessPrice")}</h2>{payload.price.hardBlock ? <p><strong>{t("hardBlocked")}</strong></p> : <>
        <p>{t("valuationHeuristic")}</p>
        <p>{t("distress")}: {rupees(payload.price.distressLowInr)} · {t("realizable")}: {rupees(payload.price.realizableMidInr)} · {t("adjusted")}: {rupees(payload.price.adjustedHighInr)} · {t("confidence")}: {t(payload.price.confidenceBand)}</p>
        <ul>{Object.entries(payload.price.haircuts).map(([name, part]) => <li key={name}>{t(name)} −{Math.round(Number(part) * 100)}%</li>)}</ul></>}
        <p>{payload.price.lenderVerdict}</p><p>{t("guidanceSource")}: {payload.guidanceSource}</p>
        {payload.sales?.map((sale: any, i: number) => <p key={i}>{sale.deedRef} · {sale.date} · {sale.village ?? "—"} · {sale.landClass ? t(sale.landClass) : "—"} · {sale.source ?? "—"} · {t(payload.evidence?.decisions?.[i]?.reason ?? "SALE_INCLUDED")}</p>)}</>}
      {payload.mediation && <><h2>{t("gatesTitle")}</h2><p>{t(payload.mediation.eligible ? "mediationOk" : "mediationNo")} {payload.mediation.reasons.map((code: string) => t(code)).join(", ")}</p>
        {payload.postMutation.map((row: any) => <p key={row.id}>{row.officialMrNumber} · {row.officialCertDatePrinted} · {t("omitted")}: {row.omittedHeirTokens.join(", ") || "—"}</p>)}<p>{t("appealWindow")}</p></>}
      {payload.outreach.length > 0 && <><h2>{t("outreachLog")}</h2><table><tbody>{payload.outreach.map((row: any, index: number) => <tr key={index}><td>{row.token}</td><td>{t(row.channel)}</td><td>{t(row.outcome)}</td><td>{row.at.slice(0, 16).replace("T", " ")}</td></tr>)}</tbody></table></>}
    </>}
    <h2>{t("bsaTitle")}</h2>
    <p className="notice notice-warn">{t("evidenceAnnexWarning")}</p>
    {[certificate.partA, certificate.partB].map(part => <table key={part.heading} className="cert"><caption>{part.heading}</caption><tbody>
      <tr><th>{t("sealHash")}</th><td><code>{part.hash}</code></td></tr><tr><th>{t("timeIst")}</th><td>{part.sealedAtIST}</td></tr><tr><th>{t("sourceDevice")}</th><td>{part.source}</td></tr>
      <tr><th>{t("deviceId")}</th><td /></tr><tr><th>{t("place")}</th><td /></tr><tr><th>{t("signature")}</th><td /></tr></tbody></table>)}
    <ul>{payload.limits?.map((code: string) => <li key={code}>{t(code)}</li>)}</ul>
    <p><strong>{payload.disclaimer}</strong></p>
  </div>, document.body);
}

export function DossiersTab({ kase }: { kase: Case }) {
  const { t } = useText();
  const { view, write } = useView(kase);
  const { save, busy } = useSave();
  const safety = useLoad<{ items: { id: string; personId: string; at: string }[] }>(is("SAFETY_LEAD", "CENTRAL_REVIEWER") ? kase.base + "/safety-alerts" : null);
  const [sheet, setSheet] = useState<unknown>();
  const [named, setNamed] = useState<string[]>([]);
  if (!view.data) return <State loading={view.loading} error={view.error} />;
  return <div className="stack">
    <Card title={t("dossierTitle")}><div className="row">{(["VAO_POUTHI", "BANK_COLLATERAL", "ADVOCATE_EXCEPTION", "DLSA_APPEAL", "POSTAL"] as const).map(type =>
      <Button key={type} kind={type === "POSTAL" ? "quiet" : undefined} disabled={busy || is("ADMIN", "DLSA_PARTNER")} onClick={async () => {
        const made = await save<{ sealed: unknown }>(kase.base + "/dossiers/" + type.toLowerCase().replaceAll("_", "-"), {});
        if (made) { setSheet(made.sealed); celebrate(innerWidth / 2, innerHeight / 3, 30); }
      }}>{t(type)}</Button>)}</div></Card>
    <InheritanceApplication kase={kase} data={view.data} />
    <ObjectionLetter village={view.data.parcel?.village} survey={view.data.parcel ? view.data.parcel.surveyNumber + "/" + view.data.parcel.hissaNumber : ""} />
    {!is("ADMIN", "DLSA_PARTNER", "SAFETY_LEAD") && <GuestLinks kase={kase} />}
    {sheet ? <Sheet sealed={sheet} close={() => setSheet(undefined)} /> : null}
    <Card title={t("outcomeTitle")}>
      {view.data.postMutation.map((row: any) => <div key={row.id} className={"notice notice-" + (row.omittedHeirTokens.length ? "bad" : "ok")}>
        <strong>{row.officialMrNumber}</strong> · {row.officialCertDatePrinted} · {row.omittedHeirTokens.length ? t("omitted") + ": " + row.omittedHeirTokens.join(", ") + ". " + t("appealWindow") : t("allMatch")}</div>)}
      {is("REVIEWER") && <Form busy={kase.busy} submit="compare" onSubmit={values => write("/official-outcome", { mrNumber: values.mrNumber, officialDatePrinted: values.officialDatePrinted, officialHeirTokens: named })}>
        <Field label="mrNumber"><input name="mrNumber" maxLength={40} required /></Field><Field label="officialDatePrinted"><input name="officialDatePrinted" maxLength={40} required /></Field>
        <fieldset><legend>{t("onRecord")}</legend>{kase.people.map((person: Person) => <label key={person.id} className="check"><input type="checkbox" checked={named.includes(person.displayToken)}
          onChange={event => setNamed(event.target.checked ? [...named, person.displayToken] : named.filter(token => token !== person.displayToken))} /><span>{person.displayToken}</span></label>)}</fieldset>
      </Form>}
    </Card>
    <Card title={t("flowTitle")}>{view.data.superflow ? <Badge tone={view.data.superflow.decision === "APPROVED" ? "ok" : "bad"}>{t(view.data.superflow.decision === "REJECTED" ? "REJECTED_FLOW" : view.data.superflow.decision)}</Badge> : <p className="muted">{t("flowNone")}</p>}</Card>
    <Holds kase={kase} data={view.data} write={write} />
    {safety.data && safety.data.items.length > 0 && <Card title={t("safetyTitle")} tone="bad">{safety.data.items.map(row => <p key={row.id}>{kase.tokens[row.personId]} · {row.at.slice(0, 16).replace("T", " ")}</p>)}</Card>}
  </div>;
}

/** Any agent answer, shown field by field in the reader's language. */
export function AgentAnswer({ value }: { value: unknown }) {
  const { t, lang } = useText();
  if (value === null || value === undefined || value === "") return null;
  if (Array.isArray(value)) return value.length ? <ul>{value.map((item, index) => <li key={index}><AgentAnswer value={item} /></li>)}</ul> : null;
  if (typeof value !== "object") return <span>{typeof value === "boolean" ? (value ? "✓" : "—") : t(String(value))}</span>;
  const rows = Object.entries(value as Record<string, unknown>).filter(([key]) => !key.endsWith(lang === "en" ? "Kn" : "En"));
  return <div className="answer">{rows.map(([key, item]) => <div key={key}><small>{key.replace(/(En|Kn)$/, "").replace(/([A-Z])/g, " $1").toLowerCase()}</small><AgentAnswer value={item} /></div>)}</div>;
}

export function MoreAgents({ kase, reload }: { kase: Case; reload: () => void }) {
  const { t } = useText();
  const ask = async (agent: string) => { const done = await kase.write("/agents", { agent }); reload(); return done; };
  const agents = [["case_planner", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]], ["doc_crosschecker", ["OPERATOR", "REVIEWER"]], ["gap_audit", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]], ["bank_objector", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]],
    ["price_narrator", ["OPERATOR", "REVIEWER"]], ["resolution_guide", ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"]]] as const;
  return <Card title={t("moreAgents")}>
    <div className="row">{agents.filter(([, roles]) => is(...roles)).map(([agent]) => <Button key={agent} kind="quiet" disabled={kase.busy} onClick={() => void ask(agent)}><Icon name="assist" />{t("agent_" + agent)}</Button>)}</div>
    {is("CENTRAL_REVIEWER") && <PrivateVoice key={kase.id} />}
  </Card>;
}

// ---------- Public pages: no sign-in ----------
export function WatchPage() {
  const { t } = useText();
  const { save, busy } = useSave();
  const [done, setDone] = useState(false);
  return <div className="stack"><h1>{t("pubWatch")}</h1><p>{t("watchIntro")}</p>
    {done ? <p className="notice notice-ok" role="status">{t("watching")}</p> : <Card><Form busy={busy} submit="startWatch" onSubmit={async values => {
      const made = await save("/v1/public/watchlist", { org: org().split("/").at(-1), district: values.district, taluk: values.taluk, hobli: values.hobli, village: values.village,
        surveyNumber: values.surveyNumber, hissaNumber: values.hissaNumber, phone: values.phone, preferredLanguage: values.preferredLanguage, relationshipClaimed: values.relationshipClaimed, consent: true });
      if (made) { setDone(true); celebrate(innerWidth / 2, innerHeight / 2); }
      return made;
    }}>
      {["district", "taluk", "hobli", "village", "surveyNumber", "hissaNumber"].map(name => <Field key={name} label={name}><input name={name} maxLength={60} required /></Field>)}
      <Field label="phone"><input name="phone" inputMode="tel" maxLength={16} required /></Field>
      <Field label="preferredLanguage"><Select name="preferredLanguage" options={["kn", "en", "ta", "te", "mr"]} label={value => ({ kn: "ಕನ್ನಡ", en: "English", ta: "தமிழ்", te: "తెలుగు", mr: "मराठी" })[value]!} /></Field>
      <Field label="relationshipClaimed"><Select name="relationshipClaimed" options={["DAUGHTER", "SON", "SPOUSE", "MOTHER", "GRANDCHILD", "OTHER"]} label={value => t(value === "SPOUSE" ? "SPOUSE_REL" : value)} /></Field>
      <div className="field-wide"><Check name="consent" label="watchConsent" required /></div>
    </Form></Card>}
  </div>;
}

export function VerifyPage() {
  const { t } = useText();
  const [hash, setHash] = useState(location.hash.split("/")[3] ?? "");
  const [found, setFound] = useState<View>();
  const [missing, setMissing] = useState(false);
  const look = async (code: string) => {
    setFound(undefined); setMissing(false);
    try { setFound(await request<View>("/v1/public/verify/" + encodeURIComponent(code))); }
    catch { setMissing(true); }
  };
  useEffect(() => { if (hash) void look(hash); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- a scanned link checks once.
  return <div className="stack"><h1>{t("pubVerify")}</h1>
    <Card><Form submit="checkSeal" onSubmit={values => { setHash(values.code!); void look(values.code!); }}><Field label="sealCode" wide><input name="code" pattern="[a-f0-9]{64}" defaultValue={hash} required /></Field></Form></Card>
    {missing && <p className="notice notice-bad" role="alert">{t("NOT_FOUND_SEAL")}</p>}
    {found && <Card tone={found.liveStatus === "NO_OBJECTION_SINCE" ? "ok" : "bad"} title={t("VERIFIED_SEAL")}>
      <p role="status" style={{ fontSize: "1.5rem", margin: 0 }}><strong>{t(found.liveStatus === "NO_OBJECTION_SINCE" ? "RELY_YES" : "RELY_NO")}</strong></p>
      <p className="muted">{t("caseCode")}: {found.caseCode}</p>
      <div className="tiles"><Figure label="confirmedCount" value={found.heirCountConfirmed + " / " + found.heirCountTotal} />
        <Figure label="disputedCount" value={String(found.heirCountDisputed)} /><Figure label="NOT_YET_CONFIRMED" value={String(Math.max(0, found.heirCountTotal - found.heirCountConfirmed - found.heirCountDisputed))} /></div>
      <p><Badge tone={found.readinessStatus === "COMPLETE" ? "ok" : "bad"}>{t(found.readinessStatus)}</Badge> · {t(found.dossierType)} · {found.sealedAtIST}</p>
      {found.liveStatus && <p className={found.liveStatus === "NO_OBJECTION_SINCE" ? "notice" : "notice notice-bad"} role="status"><strong>{t("today")}:</strong> {t(found.liveStatus)}</p>}
      {found.hasCoercionShieldActive && <p className="notice notice-warn">{t("shield")}</p>}
      {found.valuationHardBlocked && <p className="notice notice-bad">{t("hardBlocked")}</p>}
      <p className="muted">{t("relyLimit")}</p>
      <p><strong>{found.disclaimer}</strong></p>
    </Card>}
  </div>;
}
