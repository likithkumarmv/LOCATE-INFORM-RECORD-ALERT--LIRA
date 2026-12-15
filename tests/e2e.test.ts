import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { request } from "node:http";
import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { test } from "node:test";
import sharp from "sharp";
import { caseVersion, demoClient, org, pathForCase, post, propose, runStory } from "../apps/desk-cli/story.js";
import { signIn } from "../apps/desk-cli/client.js";
import { expectedReceipt } from "../apps/api/effects.js";
import { demoEmail, demoPassword } from "../fixtures/seed.js";
import { syntheticPdf } from "../fixtures/pdf.js";
import { LocalExtractor, MAX_BYTES, pdfTool, sniff } from "../packages/evidence/importer.js";
import { damagedScan } from "../fixtures/damaged-scans.js";

/** Four native-text pages followed by a scanned page, generated from fictional labels. */
async function mixedPdf(imageWithNative = false) {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="360"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="62" fill="#000"><text x="34" y="105">PARCEL: 42/2A</text><text x="34" y="220">EXTENT: 1.5 acres</text></g></svg>');
  const jpeg = await sharp(svg).jpeg().toBuffer();
  const stream = (data: Buffer) => Buffer.concat([Buffer.from(`<< /Length ${data.length} >>\nstream\n`), data, Buffer.from("\nendstream")]);
  const native = Buffer.from("BT /F1 18 Tf 40 750 Td (PARCEL: 10/2) Tj 0 -30 Td (EXTENT: 2 acres) Tj ET");
  const image = Buffer.from("q 550 0 0 180 20 500 cm /Im1 Do Q");
  const objects: Buffer[] = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [5 0 R 6 0 R 7 0 R 8 0 R 9 0 R] /Count 5 >>"),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1100 /Height 360 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from("\nendstream")]),
    ...Array.from({ length: 5 }, (_, index) => Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> >> /Contents ${index === 4 ? (imageWithNative ? 12 : 11) : 10} 0 R >>`)),
    stream(native), stream(image), stream(Buffer.concat([native, Buffer.from("\n"), image])),
  ];
  const chunks = [Buffer.from("%PDF-1.4\n")];
  const offsets = [0];
  let length = chunks[0]!.length;
  for (const [index, object] of objects.entries()) {
    offsets.push(length);
    const piece = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from("\nendobj\n")]);
    chunks.push(piece); length += piece.length;
  }
  const xref = length;
  chunks.push(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(chunks);
}

test("mixed text and scanned PDF reports processed and skipped pages", { timeout: 50_000 }, async () => {
  const result = await new LocalExtractor(resolve("artifacts/evidence-work")).extract(await mixedPdf(), "pdf", "mixed-fixture");
  assert.equal(result.pages, 5);
  assert.deepEqual(result.coverage?.pages.map(page => page.ocr), ["SKIPPED_TEXT_FIELDS_FOUND", "SKIPPED_TEXT_FIELDS_FOUND", "SKIPPED_TEXT_FIELDS_FOUND", "SKIPPED_TEXT_FIELDS_FOUND", "COMPLETED"]);
  assert(result.candidates.some(candidate => candidate.original === "10/2" && candidate.pointer.pageIndex === 0));
  assert(result.candidates.some(candidate => candidate.fieldCode === "PARCEL" && candidate.pointer.pageIndex === 4 && candidate.pointer.field?.startsWith("ocr-line-")));
  assert.equal(result.coverage?.candidatesTruncated, false);
});

test("a page with native parcel and extent still scans its embedded image", { timeout: 50_000 }, async () => {
  const result = await new LocalExtractor(resolve("artifacts/evidence-work")).extract(await mixedPdf(true), "pdf", "mixed-same-page");
  assert.equal(result.coverage?.pages[4]?.ocr, "COMPLETED");
  assert(result.candidates.some(candidate => candidate.original === "10/2" && candidate.pointer.pageIndex === 4));
  assert(result.candidates.some(candidate => candidate.fieldCode === "PARCEL" && candidate.pointer.pageIndex === 4 && candidate.pointer.field?.startsWith("ocr-line-")));
});

test("PDF reports candidate truncation while still inspecting native text on every page", { timeout: 20_000 }, async () => {
  const lines = Array.from({ length: 12 }, (_, index) => `VILLAGE: PLACE${index}`);
  const result = await new LocalExtractor(resolve("artifacts/evidence-work")).extract(syntheticPdf(lines, 4), "pdf", "many-readings");
  assert.equal(result.candidates.length, 30);
  assert.equal(result.coverage?.candidatesTruncated, true);
  assert.equal(result.coverage?.pages.length, 4);
  assert(result.coverage?.pages.every(page => page.textRead && page.ocr === "SKIPPED_LIMIT"));
});

test("T01/T02/T13/T15/T17/T19/B13 three real HTTP journeys and Kannada A4 proof", { timeout: 160_000 }, async () => {
  const output = "artifacts/e2e";
  await runStory(output);
  for (const goal of ["inherit", "sell", "borrow"]) {
    const filename = join(output, goal + ".pdf");
    const { stdout: info } = await pdfTool("pdfinfo", [filename]);
    const size = /Page size:\s+([\d.]+) x ([\d.]+) pts \(A4\)/.exec(info);
    assert(size && Math.abs(Number(size[1]) - 595.28) < 1 && Math.abs(Number(size[2]) - 841.89) < 1);
    assert.match(info, /Tagged:\s+yes/);
    assert.match(info, /Pages:\s+1\b/);
    const { stdout: text } = await pdfTool("pdftotext", ["-layout", "-enc", "UTF-8", filename, "-"]);
    if (goal === "inherit") {
      assert.match(text, /ಮಾರ್ಗದರ್ಶನ/);
      assert.match(text, /42\/2A/);
      assert.match(text.replace(/\s+/g, " "), /ಸರ್ವೇ ಕಚೇರಿ.*ಈ ನಮೂದುಗಳನ್ನು ಹೋಲಿಸಿ/);
      const { stdout: fonts } = await pdfTool("pdffonts", [filename]);
      assert.match(fonts, /NotoSansKannada/);
      assert(!text.includes("Fictional recorded holder"));
    }
    if (goal === "borrow") assert.match(text, /INR 14,70,000.*16,80,000/);
    await pdfTool("pdftoppm", ["-scale-to", "1050", "-gray", "-png", filename, join(output, goal + "-a4")]);
    const renders = (await readdir(output)).filter(path => path.startsWith(goal + "-a4-") && path.endsWith(".png"));
    assert(renders.length >= 1);
    for (const render of renders) {
      const stats = await sharp(await readFile(join(output, render))).stats();
      assert(stats.channels[0]!.min < 90 && stats.channels[0]!.max >= 250);
    }
  }
});

test("T03/B05 actual offline scanned-image OCR, bounded pages, MIME and transient custody", { timeout: 50_000 }, async () => {
  const extractor = new LocalExtractor(resolve("artifacts/evidence-work"));
  await extractor.cleanup();
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="360"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="62" fill="#000"><text x="34" y="105">PARCEL: 42/2A</text><text x="34" y="220">EXTENT: 1.5 acres</text></g></svg>');
  const png = await sharp(svg).png().toBuffer();
  const scan = await extractor.extract(png, "png", "synthetic-scan");
  assert.equal(scan.status, "CANDIDATES");
  assert.equal(scan.sha256, createHash("sha256").update(png).digest("hex"));
  assert.equal(scan.coverage?.pages[0]?.contrastRecovery, false);
  assert(scan.candidates.some(candidate => candidate.fieldCode === "PARCEL" && candidate.original === "42/2A"));
  const kannada = await extractor.extract(await readFile("fixtures/assets/kannada-mutation-scan.png"), "png", "kannada-scan");
  assert(kannada.candidates.some(candidate => candidate.fieldCode === "PARCEL" && candidate.original === "42/2A"));
  assert(kannada.candidates.some(candidate => candidate.fieldCode === "EXTENT" && candidate.original === "೧ ಎಕರೆ ೧೬ ಗುಂಟೆ"));
  const blank = await sharp({ create: { width: 800, height: 600, channels: 3, background: "white" } }).jpeg().toBuffer();
  const blankResult = await extractor.extract(blank, "jpeg", "blank-fixture");
  assert.equal(blankResult.status, "NEEDS_SOURCE");
  assert.equal(blankResult.coverage?.pages[0]?.contrastRecovery, true);
  await assert.rejects(extractor.extract(syntheticPdf(["PARCEL: 42/2"], 16), "pdf", "oversize-document"), /PDF_PAGE_LIMIT/);
  assert.throws(() => sniff(png, "application/pdf"), /UNSUPPORTED_SOURCE/);
  assert.throws(() => sniff(Buffer.alloc(MAX_BYTES + 1), "image/png"), /SOURCE_TOO_LARGE/);
  assert.throws(() => sniff(Buffer.from("%PDF-1.4\n/EmbeddedFiles /OpenAction\n%%EOF\n"), "application/pdf"), /UNSAFE_OR_LOCKED_PDF/);
  assert.deepEqual(await readdir(extractor.root), []);
});

test("damaged scan recovery reads remaining ink and withholds an erased parcel", { timeout: 30_000 }, async () => {
  const extractor = new LocalExtractor();
  const faded = await damagedScan("42/2A");
  const result = await extractor.extract(faded, "png", "faded-scan");
  assert.equal(result.sha256, createHash("sha256").update(faded).digest("hex"));
  assert(result.candidates.some(candidate => candidate.fieldCode === "PARCEL" && candidate.original === "42/2A" &&
    candidate.pointer.field?.startsWith("ocr-line-restored-")));
  assert(result.candidates.some(candidate => candidate.fieldCode === "EXTENT" && candidate.original === "2 acres"));
  const erased = await extractor.extract(await damagedScan("42/2A", true), "png", "erased-scan");
  assert(!erased.candidates.some(candidate => candidate.fieldCode === "PARCEL"));
  assert(erased.candidates.some(candidate => candidate.fieldCode === "EXTENT" && candidate.original === "2 acres"));
});

test("T08/B08 drop response, restart API process, then replay independent acknowledgement", { timeout: 90_000 }, async () => {
  const origin = "http://127.0.0.1:4314";
  const url = pathForCase("synthetic-29");
  const [operator, reviewer, receiver] = await Promise.all([demoClient("operator"), demoClient("reviewer"), demoClient("receiver")]);
  const approval = await propose(operator, reviewer, url, "SANDBOX_QUESTION", "sell");
  const token = await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, demoEmail("reviewer"), demoPassword);
  const enqueue = url + "/approved-actions/" + approval + "/enqueue";
  const key = "lost-response-" + randomUUID();
  let api: ReturnType<typeof spawn> | undefined;
  const start = async () => {
    api = spawn(process.execPath, ["--import", "tsx", "apps/api/main.ts"], {
      env: { ...process.env, LIRA_PORT: "4314" }, windowsHide: true, stdio: ["ignore", "ignore", "inherit"],
    });
    const deadline = Date.now() + 25_000;
    while (Date.now() < deadline) {
      if (api.exitCode !== null || api.signalCode !== null) throw new Error("Separate API exited before readiness");
      const response = await fetch(origin + "/v1/health/ready", { signal: AbortSignal.timeout(900) }).catch(() => undefined);
      if (response?.ok) return;
      await wait(200);
    }
    throw new Error("Separate API failed to start");
  };
  const stop = async () => {
    if (!api || api.exitCode !== null) return;
    const child = api;
    const exited = new Promise<void>(done => child.once("exit", () => done()));
    child.kill();
    await exited;
  };
  try {
    await start();
    await new Promise<void>((done, fail) => {
      const http = request(origin + enqueue, {
        method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json",
          "content-length": "2", "idempotency-key": key },
      }, response => {
        if (response.statusCode !== 202) { fail(new Error("Enqueue never committed")); return; }
        response.destroy();
        done();
      });
      http.setTimeout(10_000, () => http.destroy(new Error("Enqueue timed out")));
      http.once("error", fail);
      http.end("{}");
    });
    await stop();
    await start();
    const reference = JSON.parse(await readFile("artifacts/e2e/reference.json", "utf8"));
    const caseId = reference.packets.find((row: { goal: string }) => row.goal === "inherit").caseId;
    const sourcePath = origin + pathForCase(caseId) + "/sources";
    const operatorToken = await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, demoEmail("operator"), demoPassword);
    const outsider = await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, demoEmail("outside"), demoPassword);
    assert.equal((await fetch(sourcePath)).status, 401);
    assert.equal((await fetch(sourcePath, { headers: { authorization: "Bearer " + outsider } })).status, 404);
    const inventory = await fetch(sourcePath, { headers: { authorization: "Bearer " + operatorToken } });
    assert.equal(inventory.status, 200);
    const { items } = await inventory.json() as { items: { source: { kind: string }; reviewedFields: { pointer: { field: string } }[] }[] };
    assert.deepEqual(items.map(row => row.source.kind), ["RTC", "MUTATION", "NOTICE"]);
    assert(items[1]!.reviewedFields.some(row => row.pointer.field.startsWith("ocr-line-")));
    const retries = await Promise.all([key, randomUUID()].map(value => fetch(origin + enqueue, {
      method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json", "idempotency-key": value }, body: "{}",
    })));
    for (const response of retries) {
      assert.equal(response.status, 202);
      assert.equal((await response.json() as { id: string }).id, approval);
    }
    const path = org + "/sandbox/inbox/" + approval + "/ack";
    const receiptKey = expectedReceipt(approval);
    const receipts = await Promise.all([post(receiver, path, { receiptKey }), post(receiver, path, { receiptKey })]);
    assert(receipts.every(receipt => receipt.status === "ACKED_SANDBOX" && receipt.receiptKey === receiptKey));
  } finally { await stop(); }
});

test("T11/T20/T21 invariant help, deterministic planner and 30-case warm read envelope", { timeout: 45_000 }, async () => {
  const operator = await demoClient("operator");
  const first = await operator.request<{ items: { id: string }[]; cursor: string }>(org + "/cases");
  assert.equal(first.items.length, 20);
  const second = await operator.request<{ items: { id: string }[] }>(org + "/cases?cursor=" + encodeURIComponent(first.cursor));
  assert(new Set([...first.items, ...second.items].map(item => item.id)).size >= 30);
  const path = pathForCase("synthetic-06");
  const before = await operator.request<{ items: unknown[] }>(path + "/findings");
  const a = await (await fetch(operator.origin + "/v1/public/help/ka-demo?locale=en")).json();
  const b = await (await fetch(operator.origin + "/v1/public/help/ka-closed?locale=en")).json();
  assert.deepEqual(a, b);
  const after = await operator.request<{ items: unknown[] }>(path + "/findings");
  assert.deepEqual(after.items, before.items);
  const run = await post(operator, path + "/agent-runs", { fixtureId: "rtc-clean-v1" }, (await caseVersion(operator, path)).version);
  const record = await operator.request<{ provider: string; steps: string[] }>(path + "/agent-runs/" + run.id);
  assert.equal(record.provider, "OFF");
  assert(record.steps.length <= 5);
  const readings = [];
  for (let i = 0; i < 18; i++) {
    const start = performance.now();
    const route = pathForCase("synthetic-" + String(i + 1).padStart(2, "0"));
    if (i % 3 === 0) await operator.request(route);
    if (i % 3 === 1) await operator.request(route + "/checklist");
    if (i % 3 === 2) await operator.request(route + "/explanation");
    readings.push(performance.now() - start);
  }
  readings.sort((a, b) => a - b);
  const p95 = readings[Math.ceil(readings.length * 0.95) - 1]!;
  assert(p95 < 2000, "local p95 exceeded 2000ms");
  console.log("Warm emulator p95 (18 assigned reads): " + Math.round(p95) + " ms");

});

