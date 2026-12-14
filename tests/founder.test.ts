import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTwin } from "../packages/domain/v2/digitalTwin.js";
import { alternativePaths, cultivationHistory, independentBenchmark, minimumSafeExpense, prioritizeInterventions, renewalAnalysis, requirementConflicts, understandingCheck, valuationRange } from "../packages/domain/v2/founder.js";

const twin = buildTwin({ synthetic: true, people: [], sources: [], documents: [], spatial: { col11EncumbranceInr: 1000 }, valuationAbstention: "NO_COMPARABLES" });

test("prioritization keeps objections and rejects a false source match", () => {
  const run = (verified: boolean) => prioritizeInterventions([{ id: "sketch", label: "Shared sketch", verified, minutes: 60,
    cases: [{ id: "A", remaining: [] }, { id: "B", remaining: ["OBJECTION"] }] }])[0]!;
  assert.equal(run(true).advancingToNextReview, 1);
  assert.equal(run(true).cases[1]?.status, "SEPARATE_REVIEW_REQUIRED");
  assert.equal(run(false).advancingToNextReview, 0);
});
test("expense plan defers optional payment and range abstains without evidence", () => {
  const plan = minimumSafeExpense(twin, { appraisalInr: 3000, documentCopyInr: 100, travelInr: 200, lostWagesInr: 400 });
  assert.equal(plan.potentiallyDeferredInr, 3100);
  assert.equal(plan.unavoidableEstimateInr, 600);
  assert.equal(valuationRange({ distressLowInr: 500000, adjustedHighInr: 700000 }, 4).status, "ABSTAINED");
  const range = valuationRange({ distressLowInr: 500000, adjustedHighInr: 700000 }, 5);
  assert.deepEqual([range.lowInr, range.highInr, range.confidence], [500000, 700000, "UNCALIBRATED"]);
});
test("understanding, conflicting requirements and cultivation retain uncertainty", () => {
  assert.equal(understandingCheck("ASK_FIRST", "PAY_NOW").understood, false);
  assert.equal(requirementConflicts([{ code: "RTC", office: "A", requirement: "30 years" }, { code: "RTC", office: "B", requirement: "10 years" }]).length, 1);
  assert.equal(cultivationHistory([{ reportedBy: "staff", asOf: "2026-01-01", description: "north field", source: "family" }])[0]?.status, "REPORTED_USE_ONLY");
  assert.equal(alternativePaths(twin).length, 4);
});
test("benchmark needs cited second review and renewal checks both sides", () => {
  const pair = { provenance: "OBSERVED" as const, independentlyVerified: true, repeatVisitsBefore: 3, repeatVisitsAfter: 1, staffMinutesBefore: 90, staffMinutesAfter: 30,
    householdCostBeforeInr: 500, householdCostAfterInr: 100 };
  assert.equal(independentBenchmark([pair]).verifiedPairs, 0);
  assert.equal(independentBenchmark([{ ...pair, evidenceReference: "receipt-1" }]).verifiedPairs, 1);
  assert.equal(renewalAnalysis({ starts: 150, feeInr: 5700, fixedCostInr: 1500, variableCostPerFileInr: 20, minutesSavedPerFile: 15, hourlyValueInr: 180, usableShare: 1 }).buyerNetInr, 1050);
  assert.equal(renewalAnalysis({ starts: 150, feeInr: 5700, fixedCostInr: 1500, variableCostPerFileInr: 20, minutesSavedPerFile: 15, hourlyValueInr: 180, usableShare: 0.5 }).status, "REPRICE_OR_REDESIGN");
});
