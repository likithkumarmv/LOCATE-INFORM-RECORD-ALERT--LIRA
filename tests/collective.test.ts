import assert from "node:assert/strict";
import { test } from "node:test";
import { caseClosure, collectiveCandidates, financialOptions, institutionalEconomics } from "../packages/domain/v2/collective.js";

test("shared source groups require reviewed exact parent and source identity", () => {
  const base = { district: "D", taluk: "T", village: "V", parentSurvey: "42/1", subdivision: "A", sourceKind: "SKETCH", issuer: "Survey", reference: "S-42", version: "1", discrepancy: "EXTENT", reviewed: true };
  const groups = collectiveCandidates([
    { ...base, caseId: "A" }, { ...base, caseId: "B", subdivision: "B" },
    { ...base, caseId: "C", parentSurvey: "421" }, { ...base, caseId: "D", reviewed: false },
    { ...base, caseId: "E", version: "2" }, { ...base, caseId: "F", district: "OTHER" },
  ]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0]?.caseIds, ["A", "B"]);
  assert.equal(groups[0]?.status, "REVIEW_SHARED_SOURCE");
});
test("credit suggestion and closure abstain when evidence is incomplete", () => {
  const options = financialOptions({ agricultural: true, requestedInr: 150000, landEvidenceComplete: false, valuationStatus: "ABSTAINED" });
  assert.equal(options.routes[0]?.relevant, true);
  assert.equal(options.routes[1]?.relevant, false);
  const refused = financialOptions({ agricultural: true, requestedInr: 150000, landEvidenceComplete: true, valuationStatus: "INDICATIVE", bankReply: "BANK_REFUSED" });
  assert.equal(refused.routes[0]?.relevant, false);
  assert.equal(refused.routes[1]?.relevant, false);
  assert.equal(caseClosure({ officialOutcome: "receipt", updatedRecordChecked: false, unresolvedIssues: 1 }).status, "OPEN");
});
test("institutional economics exposes volume sensitivity", () => {
  const at150 = institutionalEconomics({ starts: 150, feeInr: 5700, fixedCostInr: 1500, variableCostPerStartInr: 20, minutesSavedPerStart: 15, staffCostPerHourInr: 180 });
  const at50 = institutionalEconomics({ starts: 50, feeInr: 5700, fixedCostInr: 1500, variableCostPerStartInr: 20, minutesSavedPerStart: 15, staffCostPerHourInr: 180 });
  assert.equal(at150.operatorSurplusInr, 1200);
  assert.ok(at150.breakEvenMinutesPerStart! < at50.breakEvenMinutesPerStart!);
});
