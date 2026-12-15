import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import type { Candidate, Field } from "../contracts/model.js";
import { LiRAError } from "../contracts/errors.js";
import { flattenScanLighting } from "./restore.js";
import { digits, parseArea } from "../domain/exact.js";

export const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 20_000_000;
const MAX_PAGES = 15;
const BUDGET_MS = 35_000;
const exec = promisify(execFile);
const markers: Record<string, Field> = {
  "SURVEY NUMBER": "PARCEL", "SURVEY NO.": "PARCEL", "SURVEY NO": "PARCEL", "SURVEY": "PARCEL",
  "SY. NO.": "PARCEL", "SY. NO": "PARCEL", "SY NO.": "PARCEL", "SY NO": "PARCEL",
  "PARCEL": "PARCEL", "ಸರ್ವೇ ಸಂಖ್ಯೆ": "PARCEL", "ಸರ್ವೆ ಸಂಖ್ಯೆ": "PARCEL",
  "EXTENT": "EXTENT", "LAND EXTENT": "EXTENT", "ವಿಸ್ತೀರ್ಣ": "EXTENT", "HOLDER": "HOLDER", "ಹಕ್ಕುದಾರ": "HOLDER",
  "VILLAGE": "VILLAGE", "ಗ್ರಾಮ": "VILLAGE", "RELATIONSHIP": "RELATIONSHIP",
  "ENCUMBRANCE": "ENCUMBRANCE", "BOUNDARY": "BOUNDARY",
};
export type EvidenceKind = "pdf" | "jpeg" | "png";
export interface ExtractionCoverage {
  pages: { pageIndex: number; textRead: boolean; ocr: "COMPLETED" | "SKIPPED_TEXT_FIELDS_FOUND" | "SKIPPED_LIMIT"; contrastRecovery?: boolean }[];
  candidatesTruncated: boolean;
}
export interface Extraction {
  pages: number;
  sha256: string;
  status: "CANDIDATES" | "NEEDS_SOURCE";
  candidates: Candidate[];
  coverage?: ExtractionCoverage;
}
export interface Extractor {
  extract(bytes: Buffer, format: EvidenceKind, sourceId: string, signal?: AbortSignal): Promise<Extraction>;
}

export function sniff(bytes: Buffer, contentType: string): EvidenceKind {
  if (bytes.length > MAX_BYTES) throw new LiRAError(413, "SOURCE_TOO_LARGE");
  let format: EvidenceKind | undefined;
  if (bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) format = "pdf";
  else if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) format = "png";
  else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) format = "jpeg";
  if (!format || contentType !== "image/" + format && !(format === "pdf" && contentType === "application/pdf")) {
    throw new LiRAError(415, "UNSUPPORTED_SOURCE");
  }
  if (format === "pdf") {
    const raw = bytes.toString("latin1");
    // PDF names allow hex-encoded characters. Inspect without unescaping any document text into a command.
    const names = raw.replace(/#([a-f\d]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
    if (!/%%EOF\s*$/.test(raw) || /\/(?:Encrypt|JavaScript|JS|Launch|EmbeddedFiles?|Filespec|OpenAction|RichMedia|XFA|URI|GoToR|GoToE|SubmitForm|ImportData|AA)\b/.test(names)) {
      throw new LiRAError(422, "UNSAFE_OR_LOCKED_PDF");
    }
  }
  return format;
}

function binary(name: string) {
  if (process.platform !== "win32") return name === "tesseract" ? process.env.LIRA_TESSERACT_PATH || name : process.env.LIRA_POPPLER_DIR ? join(process.env.LIRA_POPPLER_DIR, name) : name;
  if (name === "tesseract") return process.env.LIRA_TESSERACT_PATH ||
    [join(process.env.ProgramFiles ?? "C:/Program Files", "Tesseract-OCR", "tesseract.exe")].find(existsSync) || name;
  if (process.env.LIRA_POPPLER_DIR) return join(process.env.LIRA_POPPLER_DIR, name + ".exe");
  const installed = join(process.env.LOCALAPPDATA ?? tmpdir(), "Microsoft", "WinGet", "Packages");
  if (existsSync(installed)) {
    const packageDir = readdirSync(installed).find(entry => entry.startsWith("oschwartz10612.Poppler_"));
    if (packageDir) {
      const directory = join(installed, packageDir);
      for (const release of readdirSync(directory)) {
        const path = join(directory, release, "Library", "bin", name + ".exe");
        if (existsSync(path)) return path;
      }
    }
  }
  return name;
}

function fromText(text: string, pageIndex: number, sourceId: string, method: "text" | "ocr"): Candidate[] {
  const candidates: Candidate[] = [];
  for (const [lineIndex, line] of text.split(/\r?\n/).entries()) {
    const match = /^\s*([^:=]{2,45})\s*[:=]\s*(.{1,160})$/.exec(line);
    if (!match) continue;
    const label = match[1]!.trim().replace(/^[*+•·-]\s+/, "").replace(/\s+/g, " ").normalize("NFC").toUpperCase();
    const fieldCode = markers[label];
    if (fieldCode) candidates.push({ fieldCode, original: match[2]!, pointer: { sourceId, pageIndex,
      field: (method === "ocr" ? "ocr-line-" : "line-") + (lineIndex + 1) } });
  }
  return candidates;
}

// Restored OCR can lose punctuation after a label. Accept explicit labels only and keep only syntactically
// complete numbers and extents. Never concatenate separated digits or guess a place name from partial ink.
const recoveryLabels = Object.keys(markers).sort((left, right) => right.length - left.length);
function recoveredReadings(text: string, pageIndex: number, sourceId: string): Candidate[] {
  return text.split(/\r?\n/).flatMap((raw, index) => {
    const line = raw.trim().normalize("NFC");
    const upper = line.toUpperCase();
    const label = recoveryLabels.find(name => upper.startsWith(name) && /^[\s:=]/u.test(line.slice(name.length)));
    if (!label) return [];
    const fieldCode = markers[label]!;
    const original = line.slice(label.length).replace(/^\s*[:=]?\s*/, "");
    if (!original || original.length > 160) return [];
    if (fieldCode === "PARCEL" && !/^\d+[A-Z]?(?:\s*\/\s*\d+[A-Z]?){0,3}$/i.test(digits(original))) return [];
    if (fieldCode === "EXTENT" && (parseArea(original)?.n ?? 0n) <= 0n) return [];
    if (fieldCode !== "PARCEL" && fieldCode !== "EXTENT" && !/^[\p{L}\p{M}]+(?:[ -][\p{L}\p{M}]+)*$/u.test(original)) return [];
    return [{ fieldCode, original, pointer: { sourceId, pageIndex, field: "ocr-line-restored-" + (index + 1) } }];
  });
}

export class LocalExtractor implements Extractor {
  readonly root: string;
  private busy = 0;
  constructor(root = resolve(process.env.LIRA_TEMP_ROOT ?? join(tmpdir(), "lira-transient"))) { this.root = root; }

  async cleanup() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      const match = /^work-(\d+)-[A-Za-z0-9]+$/.exec(entry.name);
      if (!entry.isDirectory() || !match) continue;
      let alive = true;
      try { process.kill(Number(match[1]), 0); } catch (error) { alive = (error as NodeJS.ErrnoException).code !== "ESRCH"; }
      if (!alive) await rm(join(this.root, entry.name), { recursive: true, force: true });
    }
  }

  async extract(bytes: Buffer, format: EvidenceKind, sourceId: string, signal?: AbortSignal): Promise<Extraction> {
    if (this.busy >= 2) throw new LiRAError(429, "DESK_BUSY");
    this.busy += 1;
    let directory: string | undefined;
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const budget = AbortSignal.timeout(BUDGET_MS);
    const operation = signal ? AbortSignal.any([signal, budget]) : budget;
    try {
      sniff(bytes, format === "pdf" ? "application/pdf" : "image/" + format);
      operation.throwIfAborted();
      await mkdir(this.root, { recursive: true, mode: 0o700 });
      directory = await mkdtemp(join(this.root, "work-" + process.pid + "-"));
      const cwd = directory;
      const run = async (name: string, args: string[]) => {
        const { stdout } = await exec(binary(name), args, {
          cwd, signal: operation, timeout: 15_000, maxBuffer: 1024 * 1024, windowsHide: true, shell: false,
          env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
            TEMP: cwd, TMP: cwd, LANG: "C", LC_ALL: "C", OMP_THREAD_LIMIT: "1", HOME: cwd,
            HTTP_PROXY: "http://127.0.0.1:1", HTTPS_PROXY: "http://127.0.0.1:1" },
        });
        return stdout;
      };
      // Sparse (11) then automatic (3) layout: Tesseract builds disagree on which one keeps the "A" in a Kannada-page
      // "42/2A", so every distinct reading becomes a candidate and the human reviewer chooses.
      const ocr = async (file: string, pageIndex: number) => {
        const rows: Candidate[] = [];
        for (const psm of ["11", "3"]) {
          const text = await run("tesseract", [file, "stdout", "--tessdata-dir",
            resolve(process.env.TESSDATA_PREFIX ?? "packages/evidence/tessdata"), "-l", "kan+eng", "--psm", psm]);
          for (const row of fromText(text, pageIndex, sourceId, "ocr")) {
            if (!rows.some(seen => seen.fieldCode === row.fieldCode && seen.original === row.original)) rows.push(row);
          }
        }
        return rows;
      };
      // A bounded local fallback for low-contrast scans. Preserve all original readings and
      // add conflicting restored readings as separate, unconfirmed candidates for review.
      const ocrWithRecovery = async (file: string, pageIndex: number) => {
        const rows = await ocr(file, pageIndex);
        const hasKeyFields = () => rows.some(row => row.fieldCode === "PARCEL" && /^\d+[A-Z]?(?:\s*\/\s*\d+[A-Z]?){0,3}$/i.test(digits(row.original.trim()))) &&
          rows.some(row => row.fieldCode === "EXTENT" && (parseArea(row.original)?.n ?? 0n) > 0n);
        if (hasKeyFields()) return { rows, contrastRecovery: false };
        operation.throwIfAborted();
        const restored = join(cwd, `contrast-${pageIndex}.png`);
        await sharp(file, { limitInputPixels: MAX_PIXELS, failOn: "error" }).greyscale().normalise().png().toFile(restored);
        const text = await run("tesseract", [restored, "stdout", "--tessdata-dir",
          resolve(process.env.TESSDATA_PREFIX ?? "packages/evidence/tessdata"), "-l", "kan+eng", "--psm", "11"]);
        for (const row of fromText(text, pageIndex, sourceId, "ocr")) {
          if (!rows.some(seen => seen.fieldCode === row.fieldCode && seen.original === row.original)) {
            rows.push({ ...row, pointer: { ...row.pointer, field: row.pointer.field?.replace("ocr-line-", "ocr-line-contrast-") } });
          }
        }
        if (!hasKeyFields()) {
          operation.throwIfAborted();
          const flattened = join(cwd, `lighting-${pageIndex}.png`);
          await writeFile(flattened, await flattenScanLighting(sharp(file, { limitInputPixels: MAX_PIXELS, failOn: "error" })), { mode: 0o600, flag: "wx" });
          const recovered = await run("tesseract", [flattened, "stdout", "--tessdata-dir",
            resolve(process.env.TESSDATA_PREFIX ?? "packages/evidence/tessdata"), "-l", "kan+eng", "--psm", "6"]);
          for (const reading of recoveredReadings(recovered, pageIndex, sourceId)) {
            if (!rows.some(row => row.fieldCode === reading.fieldCode && row.original === reading.original)) rows.push(reading);
          }
        }
        return { rows, contrastRecovery: true };
      };
      const upload = join(cwd, "source." + format);
      let pages = 1;
      const candidates: Candidate[] = [];
      const coverage: ExtractionCoverage = { pages: [], candidatesTruncated: false };
      if (format === "pdf") {
        await writeFile(upload, bytes, { mode: 0o600, flag: "wx" });
        const info = await run("pdfinfo", [upload]);
        if (!/^Encrypted:\s+no\b/im.test(info) || !/^JavaScript:\s+no\b/im.test(info)) throw new LiRAError(422, "UNSAFE_OR_LOCKED_PDF");
        pages = Number(/^Pages:\s+(\d+)/im.exec(info)?.[1]);
        if (!Number.isInteger(pages) || pages < 1 || pages > MAX_PAGES) throw new LiRAError(422, "PDF_PAGE_LIMIT");
        const attached = await run("pdfdetach", ["-list", upload]);
        if (!/^0 embedded files/i.test(attached)) throw new LiRAError(422, "UNSAFE_OR_LOCKED_PDF");
        const text = await run("pdftotext", ["-f", "1", "-l", String(pages), "-layout", "-enc", "UTF-8", upload, "-"]);
        // A page can have both native parcel/extent text and an embedded scan with additional
        // or conflicting values. pdfimages lists images actually drawn on each page.
        const imageList = await run("pdfimages", ["-list", upload]);
        const pagesWithImages = new Set(imageList.split(/\r?\n/).flatMap(line => {
          const match = /^\s*(\d+)\s+\d+\s+(?:image|mask|smask)\s/i.exec(line);
          return match ? [Number(match[1]) - 1] : [];
        }));
        const extractedPages = text.split("\f");
        for (let index = 0; index < pages; index++) {
          candidates.push(...fromText(extractedPages[index] ?? "", index, sourceId, "text"));
        }
        let ocrPages = 0;
        for (let index = 0; index < pages; index++) {
          const found = new Set(candidates.filter(row => row.pointer.pageIndex === index).map(row => row.fieldCode));
          if (found.has("PARCEL") && found.has("EXTENT") && !pagesWithImages.has(index)) {
            coverage.pages.push({ pageIndex: index, textRead: true, ocr: "SKIPPED_TEXT_FIELDS_FOUND" });
            continue;
          }
          if (ocrPages >= 3 || candidates.length >= 30) {
            coverage.pages.push({ pageIndex: index, textRead: true, ocr: "SKIPPED_LIMIT" });
            continue;
          }
          ocrPages++;
          const prefix = join(cwd, "scan-" + index);
          await run("pdftoppm", ["-f", String(index + 1), "-l", String(index + 1), "-singlefile", "-scale-to", "2600", "-png", upload, prefix]);
          const imagePath = prefix + ".png";
          if ((await stat(imagePath)).size > MAX_BYTES * 2) throw new LiRAError(422, "PIXEL_LIMIT");
          const scanned = await ocrWithRecovery(imagePath, index);
          candidates.push(...scanned.rows.filter(row => !candidates.some(existing => existing.pointer.pageIndex === index &&
            existing.fieldCode === row.fieldCode && existing.original === row.original)));
          coverage.pages.push({ pageIndex: index, textRead: true, ocr: "COMPLETED", contrastRecovery: scanned.contrastRecovery });
        }
      } else {
        const decoded = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error", sequentialRead: true });
        const metadata = await decoded.metadata();
        if (metadata.format !== format || !metadata.width || !metadata.height ||
          metadata.width * metadata.height > MAX_PIXELS || (metadata.pages ?? 1) !== 1) throw new LiRAError(422, "PIXEL_LIMIT_OR_IMAGE_FORMAT");
        const normalized = join(cwd, "normalized.png");
        await decoded.rotate().flatten({ background: "#ffffff" }).greyscale()
          .resize({ width: 2600, height: 2600, fit: "inside", withoutEnlargement: true }).png().toFile(normalized);
        const scanned = await ocrWithRecovery(normalized, 0);
        candidates.push(...scanned.rows);
        coverage.pages.push({ pageIndex: 0, textRead: false, ocr: "COMPLETED", contrastRecovery: scanned.contrastRecovery });
      }
      coverage.candidatesTruncated = candidates.length > 30;
      return { pages, sha256, status: candidates.length ? "CANDIDATES" : "NEEDS_SOURCE", candidates: candidates.slice(0, 30), coverage };
    } catch (error) {
      if (error instanceof LiRAError) throw error;
      const code = (error as NodeJS.ErrnoException).code;
      throw new LiRAError(operation.aborted ? 503 : code === "ENOENT" ? 503 : 422,
        operation.aborted ? "SOURCE_WORKER_TIMEOUT" : code === "ENOENT" ? "SOURCE_WORKER_UNAVAILABLE" : "SOURCE_UNREADABLE_USE_MANUAL");
    } finally {
      try { if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); }
      finally { this.busy -= 1; }
    }
  }
}

// Available to the local CLI for visual verification with the same pinned installation.
export async function pdfTool(name: "pdfinfo" | "pdftoppm" | "pdftotext" | "pdffonts", args: string[]) {
  return exec(binary(name), args, { shell: false, windowsHide: true, timeout: 15_000, maxBuffer: 1024 * 1024 });
}


