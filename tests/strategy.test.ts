import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTwin } from "../packages/domain/v2/digitalTwin.js";
import { earlyDetection, familyConsequence, goalPathways, householdSheet, impactEvidence, institutionalRoi, manualComparison, returnReasonAnalysis, stateExpansion, syntheticValuationExample } from "../packages/domain/v2/strategy.js";

const twin = buildTwin({ synthetic: true, parcel: { village: "Demo", surveyNumber: "42", hissaNumber: "1" }, people: [], sources: [], documents: [],
  spatial: { col11EncumbranceInr: 1000 }, filing: { ecYears: 0 }, valuationAbstention: "NO_COMPARABLES" });

test("family correction preview preserves separate case decisions and goal paths", () => {
  const impact = familyConsequence(["A", "B", "B"], false, ["A"]);
  assert.equal(impact.length, 2);
  assert.equal(impact[0]?.packetStatus, "REVIEW_REQUIRED");
  assert.equal(impact[1]?.packetStatus, "UNCHANGED");
  const paths = goalPathways(twin);
  assert.deepEqual(paths.map(path => path.goal), ["MUTATION", "PARTITION", "SALE", "LOAN"]);
  assert.ok(paths.find(path => path.goal === "LOAN")!.blockers.length > paths.find(path => path.goal === "MUTATION")!.blockers.length);
});

test("household sheet, event trigger, and state expansion label uncertainty", () => {
  assert.equal(householdSheet(twin, "KA", { travelInr: 100, lostWagesInr: 200, documentInr: 50 }).costs.totalInr, 350);
  assert.throws(() => householdSheet(twin, "KA", { travelInr: -1 }));
  assert.equal(earlyDetection("DEATH", twin).prediction, false);
  assert.equal(stateExpansion("MH").localRuleStatus, "LOCAL_REVIEW_REQUIRED");
  assert.equal(stateExpansion("KA").recordName, "RTC (Pahani)");
  assert.equal(syntheticValuationExample([29, 20, 25, 22, 24], 2).grossReferenceLakh, 48);
  assert.throws(() => syntheticValuationExample([20, 22], 2));
});

test("return analysis and independently checked paired measurement keep provenance", () => {
  const reasons = returnReasonAnalysis([{ code: "MISSING_RTC", provenance: "SYNTHETIC" }, { code: "MISSING_RTC", provenance: "OBSERVED" }]);
  assert.deepEqual([reasons[0]?.observed, reasons[0]?.synthetic], [1, 1]);
  const pair = { provenance: "OBSERVED" as const, repeatVisitsBefore: 3, repeatVisitsAfter: 1, staffMinutesBefore: 90, staffMinutesAfter: 30,
    householdCostBeforeInr: 700, householdCostAfterInr: 200, householdTravelMinutesBefore: 120, householdTravelMinutesAfter: 40 };
  const mixed = impactEvidence([pair, { ...pair, provenance: "SYNTHETIC" }]);
  assert.equal(mixed.observed.householdTravelMinutesSaved, 80);
  assert.equal(mixed.synthetic.cases, 1);
  assert.equal(institutionalRoi(mixed, 180, 100).measuredTimeValueInr, 180);
  assert.equal(manualComparison([pair]).status, "NOT_INDEPENDENTLY_VERIFIED");
  assert.equal(manualComparison([{ ...pair, independentlyVerified: true }]).pairedCases, 1);
});
