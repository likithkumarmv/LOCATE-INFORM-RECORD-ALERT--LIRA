// Standalone synthetic OCR smoke check using a locally installed Tesseract executable.
import sharp from "sharp";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const executable = process.env.LIRA_TESSERACT_PATH || "C:\\Program Files\\Tesseract-OCR\\tesseract.exe";
const labels = ["Survey 42/1", "Village DEMO", "Extent 2 acres"];
const image = `<svg width="1000" height="300" xmlns="http://www.w3.org/2000/svg"><rect width="1000" height="300" fill="white"/>${labels.map((line, i) => `<text x="35" y="${75 + i * 78}" font-family="Arial" font-size="38" fill="black">${line}</text>`).join("")}</svg>`;
const directory = mkdtempSync(join(tmpdir(), "lira-ocr-"));
try {
  const path = join(directory, "synthetic-land-record.png");
  writeFileSync(path, await sharp(Buffer.from(image)).png().toBuffer());
  const run = spawnSync(executable, [path, "stdout", "-l", "eng", "--psm", "6"], { encoding: "utf8", timeout: 30000 });
  if (run.error || run.status !== 0) throw new Error("Local OCR unavailable: " + (run.error?.message ?? run.stderr));
  const normalized = run.stdout.replace(/\s+/g, " ").toLowerCase();
  const matched = labels.filter(label => normalized.includes(label.toLowerCase()));
  console.log(JSON.stringify({ engine: "LOCAL_TESSERACT", document: "generated synthetic PNG", expected: labels.length,
    exact: matched.length, recall: matched.length / labels.length, recognizedText: run.stdout.trim(),
    limitation: "This tests local Tesseract on a clean English synthetic image. LiRA's Gemini OCR provider and real Kannada or handwritten records are not measured." }, null, 2));
  if (matched.length !== labels.length) process.exitCode = 1;
} finally { rmSync(directory, { recursive: true, force: true }); }
