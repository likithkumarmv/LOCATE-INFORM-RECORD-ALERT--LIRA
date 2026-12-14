import sharp from "sharp";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const directory = resolve("artifacts/ocr-400");
mkdirSync(directory, { recursive: true });
const engine = process.env.LIRA_TESSERACT_PATH ?? "C:\\Program Files\\Tesseract-OCR\\tesseract.exe";
const model = resolve("artifacts/ocr-models");
const results = [];
for (let index = 0; index < 400; index++) {
  const category = ["english", "kannada", "mixed", "blurred", "rotated", "low-contrast", "table", "damaged"][Math.floor(index / 50)];
  const number = String(100 + index);
  const lines = category === "kannada" ? ["ಗ್ರಾಮ ಮಾದರಿ", "ಸರ್ವೆ ಸಂಖ್ಯೆ " + number, "ವಿಸ್ತೀರ್ಣ 2 ಎಕರೆ"] : category === "mixed" ? ["ಗ್ರಾಮ DEMO", "Survey " + number, "Extent 2 acres"] : ["Village DEMO", "Survey " + number, "Extent 2 acres"];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="320"><rect width="1000" height="320" fill="white"/>${lines.map((line, i) => `<text x="40" y="${70 + i * 85}" font-size="36" font-family="Nirmala UI,Arial" fill="${category === "low-contrast" ? "#999" : "black"}">${line}</text>`).join("")}${category === "table" ? '<path d="M20 100H980M20 185H980M20 270H980" stroke="black"/>' : ""}${category === "damaged" ? '<rect x="180" y="20" width="15" height="280" fill="white"/>' : ""}</svg>`;
  let image = sharp(Buffer.from(svg));
  if (category === "blurred") image = image.blur(1.3);
  if (category === "rotated") image = image.rotate(3, { background: "white" });
  const path = resolve(directory, `${index}.png`);
  await image.png().toFile(path);
  const start = performance.now();
  const run = spawnSync(engine, [path, "stdout", "--tessdata-dir", model, "-l", "eng+kan", "--psm", "6"], { encoding: "utf8", timeout: 30000 });
  const normalized = (run.stdout ?? "").normalize("NFC").replace(/\s+/g, " ").toLowerCase();
  results.push({ index, category, expected: lines, extracted: run.stdout?.trim() ?? "", exactFields: lines.filter(line => normalized.includes(line.normalize("NFC").toLowerCase())).length,
    failed: run.status !== 0, durationMs: Math.round(performance.now() - start) });
  if ((index + 1) % 50 === 0) console.log("OCR processed " + (index + 1) + "/400");
}
const categories = Object.fromEntries([...new Set(results.map(row => row.category))].map(category => {
  const rows = results.filter(row => row.category === category);
  return [category, { documents: rows.length, exactFieldRecall: rows.reduce((sum, row) => sum + row.exactFields, 0) / (rows.length * 3), failures: rows.filter(row => row.failed).length }];
}));
writeFileSync(resolve(directory, "report.json"), JSON.stringify({ synthetic: true, engine: "Tesseract eng+kan", categories, results,
  limitations: "Generated printed images. No handwriting or actual land transactions. Results measure this OCR engine and these fonts only." }, null, 2));
console.log(JSON.stringify(categories, null, 2));
