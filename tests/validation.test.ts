import assert from "node:assert/strict";
import { test } from "node:test";
import { polygonArea, matchEntity, valuationBacktest, calibrateInterval, rectangleOverlap } from "../packages/domain/v2/validation.js";
import { buildTwin, simulateTwin } from "../packages/domain/v2/digitalTwin.js";
test("synthetic geometry area is orientation independent and refuses open rings", () => {
  const ring: [number, number][] = [[0, 0], [10, 0], [10, 20], [0, 20], [0, 0]];
  assert.equal(polygonArea(ring), 200);
  assert.equal(polygonArea([...ring].reverse()), 200);
  assert.throws(() => polygonArea(ring.slice(0, -1)));
});
test("synthetic parcels distinguish overlap from a shared boundary", () => {
  const first: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  const second = first.map(([x, y]) => [x + 5, y] as [number, number]);
  assert.equal(rectangleOverlap(first, second).overlapSquareMetres, 50);
  assert.equal(rectangleOverlap(first, first.map(([x, y]) => [x + 10, y])).overlaps, false);
  assert.throws(() => rectangleOverlap(first, [[0, 0], [1, 1], [2, 0], [0, 0]]));
});
test("backtest measures errors and interval misses rather than claiming calibration", () => {
  assert.deepEqual(valuationBacktest([{ observed: 100, predicted: 90, lower: 80, upper: 95 }, { observed: 100, predicted: 110, lower: 90, upper: 120 }]),
    { count: 2, medianAbsolutePercentageError: 0.1, intervalCoverage: 0.5 });
  assert.throws(() => valuationBacktest([]));
});
test("uncertainty calibration uses independent residuals and rejects unsupported sample sizes", () => {
  assert.equal(calibrateInterval(Array.from({ length: 99 }, (_, i) => i + 1)).radius, 90);
  assert.throws(() => calibrateInterval([1, 2]));
  const calibration = calibrateInterval(Array.from({ length: 99 }, (_, i) => i + 1));
  const heldOut = Array.from({ length: 100 }, (_, i) => ({ observed: 1000 + i, predicted: 1000, lower: 1000 - calibration.radius, upper: 1000 + calibration.radius }));
  assert.equal(valuationBacktest(heldOut).intervalCoverage, 0.91);
});
test("parcel suffix and punctuation differences cannot silently merge identities", () => {
  assert.equal(matchEntity({ parcel: "42/1" }, { parcel: "421" }).parcelMatch, false);
  assert.equal(matchEntity({ parcel: "42/1" }, { parcel: " 42/1 " }).parcelMatch, true);
});
test("combined simulations preserve unrelated restrictions and order final review", () => {
  const twin = buildTwin({ people: [], sources: [], documents: [{ id: "record", discrepancyFlags: [{ code: "MEMBER_NOT_DECLARED", severity: "BLOCKER" }] }],
    reconciliation: { rtcAcres: 2, akarbandAcres: 1, extentMismatchPct: 0.5, flags: [] }, spatial: { col11EncumbranceInr: 100 } });
  const result = simulateTwin(twin, "LOAN", ["RESOLVE_DOCUMENT_CONFLICT", "CLEAR_CHARGE"]);
  assert(result.issues.some(row => row.code === "MEMBER_NOT_DECLARED"));
  assert(!result.issues.some(row => row.code === "EXTENT_MISMATCH" || row.code === "OPEN_CHARGE"));
  assert.equal(result.plan.at(-1)!.dependsOn.length, result.plan.length - 1);
});
