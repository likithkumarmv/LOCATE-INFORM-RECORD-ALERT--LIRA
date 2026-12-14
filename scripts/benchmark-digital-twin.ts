/** Synthetic checks for the twin, comparable sale filtering and optional live OCR. No applicant data. */
import sharp from "sharp";
import { buildTwin, simulateTwin } from "../packages/domain/v2/digitalTwin.js";
import { saleEvidence, type Sale } from "../packages/domain/v2/sales.js";
import { ocrImage } from "../apps/api/adapters/ocr.js";

const sample = buildTwin({ parcel: { village: "Demo Village", surveyNumber: "42", hissaNumber: "1" },
  people: [{ displayToken: "H1", relationToDeceased: { kin: "CHILD", claim: "REPORTED_CLAIM" } }], sources: [],
  documents: [{ id: "synthetic-rtc", discrepancyFlags: [{ code: "MEMBER_NOT_DECLARED", severity: "BLOCKER" }] }],
  reconciliation: { rtcAcres: 2, akarbandAcres: 1.8, extentMismatchPct: 0.1, flags: [] },
  spatial: { col11EncumbranceInr: 10000 }, filing: {}, evidence: { count: 0 }, valuationAbstention: "NO_COMPARABLES" });
const current = simulateTwin(sample, "LOAN", "CURRENT");
const newHeir = simulateTwin(sample, "LOAN", "ADD_MISSING_HEIR");
if (!current.steps.length || !newHeir.issues.some(row => row.code === "POSSIBLE_MISSING_HEIR")) throw new Error("Twin scenario failed");

const today = new Date().toISOString().slice(0, 10);
const good = (id: number): Sale => ({ deedRef: "DEED-" + id, date: today, acres: 1, guntas: 0, priceInr: 400000 + id * 1000,
  related: false, village: "Demo Village", landClass: "DRY", source: "SYNTHETIC_REGISTERED_DEED" });
const cases = [
  { name: "five valid", sales: [1, 2, 3, 4, 5].map(good), expected: 5 },
  { name: "related and duplicate", sales: [good(1), { ...good(2), related: true }, good(1)], expected: 1 },
  { name: "wrong village", sales: [{ ...good(1), village: "Other Village" }], expected: 0 },
];
const outcomes = cases.map(row => ({ name: row.name, expected: row.expected,
  actual: saleEvidence(row.sales, 300000, new Date().toISOString(), { village: "Demo Village", landClass: "DRY" }).count }));
if (outcomes.some(row => row.actual !== row.expected)) throw new Error("Comparable sale benchmark failed");

let ocr: object = { status: "NOT_RUN", reason: "Set LIRA_OCR_GEMINI_KEY to measure the actual OCR provider on synthetic images" };
if (process.env.LIRA_OCR_GEMINI_KEY) {
  const labels = ["Survey Number 42/1", "Village Demo Village", "Extent 2 acres"];
  const svg = `<svg width="900" height="260" xmlns="http://www.w3.org/2000/svg"><rect width="900" height="260" fill="white"/>${labels.map((line, i) => `<text x="35" y="${65 + i * 70}" font-family="Arial" font-size="30">${line}</text>`).join("")}</svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const found = await ocrImage({ apiKey: process.env.LIRA_OCR_GEMINI_KEY, model: process.env.LIRA_OCR_MODEL ?? "gemini-2.5-flash-lite" },
    { base64: png.toString("base64"), mime: "image/png" });
  const matched = labels.filter(label => found.text.toLowerCase().includes(label.toLowerCase()));
  ocr = { status: "MEASURED", syntheticFields: labels.length, exactFields: matched.length, recall: matched.length / labels.length,
    limitations: "One clean synthetic image. Handwritten, damaged and Kannada records need separate labeled samples." };
}
console.log(JSON.stringify({ twin: { currentSteps: current.steps.length, missingHeirDetected: true }, valuation: outcomes, ocr }, null, 2));
