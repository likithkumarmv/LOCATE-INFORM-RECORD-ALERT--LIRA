import { spawn } from "node:child_process";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { LiRAError } from "../contracts/errors.js";
import { MAX_BYTES, type EvidenceKind, type Extraction, type Extractor } from "./importer.js";

const worker = fileURLToPath(new URL("./parse-worker" + extname(fileURLToPath(import.meta.url)), import.meta.url));
const typedCodes = new Set(["SOURCE_TOO_LARGE", "UNSUPPORTED_SOURCE", "UNSAFE_OR_LOCKED_PDF", "PDF_PAGE_LIMIT",
  "PIXEL_LIMIT", "PIXEL_LIMIT_OR_IMAGE_FORMAT", "SOURCE_WORKER_TIMEOUT", "SOURCE_WORKER_UNAVAILABLE", "SOURCE_UNREADABLE_USE_MANUAL"]);
export class ProcessExtractor implements Extractor {
  async extract(bytes: Buffer, format: EvidenceKind, sourceId: string, signal?: AbortSignal): Promise<Extraction> {
    if (bytes.length > MAX_BYTES) throw new LiRAError(413, "SOURCE_TOO_LARGE");
    const budget = AbortSignal.timeout(43_000);
    const operation = signal ? AbortSignal.any([signal, budget]) : budget;
    const isolated = Object.fromEntries(["PATH", "PATHEXT", "SYSTEMROOT", "SystemRoot", "WINDIR", "ProgramFiles", "ProgramFiles(x86)",
      "LOCALAPPDATA", "TEMP", "TMP", "LIRA_POPPLER_DIR", "LIRA_TESSERACT_PATH", "TESSDATA_PREFIX", "LIRA_TEMP_ROOT"]
      .flatMap(key => process.env[key] ? [[key, process.env[key]!]] : []));
    isolated.HTTP_PROXY = "http://127.0.0.1:1";
    isolated.HTTPS_PROXY = "http://127.0.0.1:1";
    const args = worker.endsWith(".ts") ? ["--import", "tsx"] : [];
    return new Promise((done, fail) => {
      if (operation.aborted) { fail(new LiRAError(503, "SOURCE_WORKER_TIMEOUT")); return; }
      const child = spawn(process.execPath, ["--max-old-space-size=128", ...args, worker, format, sourceId], {
        stdio: ["pipe", "pipe", "ignore"], env: isolated, shell: false, windowsHide: true, signal: operation,
      });
      const output: Buffer[] = [];
      let size = 0;
      child.stdout.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 128 * 1024) child.kill();
        else output.push(chunk);
      });
      child.stdin.on("error", () => { /* the exit event handles an early worker stop */ });
      child.once("error", () => fail(new LiRAError(503, operation.aborted ? "SOURCE_WORKER_TIMEOUT" : "SOURCE_WORKER_UNAVAILABLE")));
      child.once("close", code => {
        if (code !== 0 || size > 128 * 1024) { fail(new LiRAError(503, "SOURCE_WORKER_UNAVAILABLE")); return; }
        try {
          const parsed = JSON.parse(Buffer.concat(output).toString("utf8")) as Extraction & { error?: { status: number; code: string } };
          if (parsed.error && typedCodes.has(parsed.error.code)) {
            fail(new LiRAError(parsed.error.status, parsed.error.code));
          } else if (Array.isArray(parsed.candidates) && parsed.candidates.length <= 30 && parsed.pages >= 1 && parsed.pages <= 15 &&
            /^[a-f0-9]{64}$/.test(parsed.sha256) && ["CANDIDATES", "NEEDS_SOURCE"].includes(parsed.status)) done(parsed);
          else fail(new LiRAError(503, "SOURCE_WORKER_UNAVAILABLE"));
        } catch { fail(new LiRAError(503, "SOURCE_WORKER_UNAVAILABLE")); }
      });
      child.stdin.end(bytes);
    });
  }
}

