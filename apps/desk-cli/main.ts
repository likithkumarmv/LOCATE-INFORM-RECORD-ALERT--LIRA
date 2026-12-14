import { readFile, stat, writeFile } from "node:fs/promises";
import type { Static } from "@sinclair/typebox";
import { LocalExtractor, MAX_BYTES, sniff } from "../../packages/evidence/importer.js";
import type { timeline } from "../../packages/contracts/schema.js";
import { demoOrg } from "../../fixtures/seed.js";
import { loadConfig, realData } from "../api/config.js";
import { publicHelp } from "../../packages/domain/explain.js";
import { demoHelp } from "../../packs/karnataka.js";
import { ApiError, Client } from "./client.js";
import { caseVersion, demoClient, post, runPlan, runStory } from "./story.js";

const [command, ...args] = process.argv.slice(2);
const usage = "desk [--demo] <case ID | explain ID [kn|en] | plan CASE [FIXTURE] | import CASE FILE MIME METADATA_JSON_PATH | packet CASE PACKET OUTPUT | replay CASE ACTION | request METHOD /v1/... [BODY_JSON] [VERSION]>\ndesk demo [OUTPUT] · desk inspect FILE MIME · desk offline-help [kn|en] · desk jurisdictions [CODE]";
try {
  if (command === "demo") {
    await runStory(args[0] ?? "artifacts/demo");
  } else if (command === "jurisdictions") {
    const client = new Client(process.env.LIRA_API_URL ?? "http://127.0.0.1:4312");
    const suffix = args[0] ? "/" + encodeURIComponent(args[0]) : "";
    const directory = await client.request("/v1/public/jurisdictions" + suffix);
    console.log(JSON.stringify(directory, null, 2));
  } else if (command === "offline-help") {
    const help = realData(process.env.LIRA_MODE as never) ? loadConfig().desk!.publicHelp : demoHelp;
    console.log(JSON.stringify(publicHelp(help, args[0] === "kn" ? "kn" : "en", new Date().toISOString()), null, 2));
  } else if (command === "inspect" && args[0] && args[1]) {
    if ((await stat(args[0])).size > MAX_BYTES) throw new Error("SOURCE_TOO_LARGE");
    const bytes = await readFile(args[0]);
    const extractor = new LocalExtractor();
    await extractor.cleanup();
    const result = await extractor.extract(bytes, sniff(bytes, args[1]), "desk-preview");
    console.log(JSON.stringify(result, null, 2));
    if (result.coverage?.pages.some(page => page.ocr === "SKIPPED_LIMIT")) console.error("Some pages were not OCRed because the processing limit was reached. Review those pages manually.");
    if (result.coverage?.candidatesTruncated) console.error("Some readings were omitted because the candidate limit was reached. Review the original document.");
    if (result.coverage?.pages.some(page => page.ocr === "SKIPPED_TEXT_FIELDS_FOUND")) console.error("Pages with parcel and extent in native text and no embedded image were not OCRed. Check the original pages manually.");
  } else if (command) {
    const demo = command === "--demo";
    const argv = demo ? args : [command, ...args];
    const token = process.env.LIRA_STAFF_ID_TOKEN;
    const client = demo ? await demoClient(process.env.LIRA_DEMO_SEAT === "reviewer" ? "reviewer" : "operator") :
      token ? new Client(process.env.LIRA_API_URL ?? "http://127.0.0.1:4312", token) : undefined;
    if (!client) throw new Error("STAFF_TOKEN_REQUIRED");
    const [operation, id, ref, output, version] = argv;
    const base = "/v1/orgs/" + encodeURIComponent(process.env.LIRA_ORG ?? demoOrg) + "/cases/" + encodeURIComponent(id ?? "");
    if (operation === "case" && id) console.log(await client.request(base));
    else if (operation === "explain" && id && (!ref || ["kn", "en"].includes(ref))) {
      const view = await client.request<{ lines: { lineText: string }[]; assistance: { noPhone: string; teachBack: string } }>(base + "/explanation" + (ref ? "?locale=" + ref : ""));
      for (const line of view.lines) console.log(line.lineText);
      console.log(view.assistance.noPhone + "\n" + view.assistance.teachBack);
    } else if (operation === "plan" && id) {
      console.log(await runPlan(client, base, ref));
    } else if (operation === "import" && id && ref && output && version) {
      if (!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/.test(client.origin)) throw new Error("DESK_LOOPBACK_REQUIRED");
      if ((await stat(ref)).size > MAX_BYTES || (await stat(version)).size > 2048) throw new Error("SOURCE_TOO_LARGE");
      const bytes = await readFile(ref);
      sniff(bytes, output);
      const payload = new FormData();
      payload.set("metadata", await readFile(version, "utf8"));
      payload.set("file", new Blob([new Uint8Array(bytes)], { type: output }), "desk-source");
      console.log(await post(client, base + "/sources/import", payload, (await caseVersion(client, base)).version));
    } else if (operation === "packet" && id && ref && output) {
      await writeFile(output, await client.request<Buffer>(base + "/packets/" + encodeURIComponent(ref) + "/pdf", { binary: true }), { flag: "wx", mode: 0o600 });
    } else if (operation === "replay" && id && ref) {
      const status = await client.request<{ status: string; receipt: { receiptKey: string } | null }>(base + "/actions/" + encodeURIComponent(ref));
      if (output && (status.status !== "ACKED_SANDBOX" || status.receipt?.receiptKey !== output)) throw new Error("REPLAY_RECEIPT_MISMATCH");
      if (version) {
        type FollowUp = Static<typeof timeline>["followUp"];
        const saved = JSON.parse(await readFile(version, "utf8")) as { followUp?: FollowUp };
        if (saved.followUp) {
          const { followUp } = await client.request<Static<typeof timeline>>(base + "/timeline?limit=1");
          const expected = saved.followUp;
          if (followUp.nextReminder?.id !== expected.nextReminder?.id || followUp.nextReminder?.internalDueAt !== expected.nextReminder?.internalDueAt ||
            followUp.latestVerifiedSource?.id !== expected.latestVerifiedSource?.id ||
            followUp.latestVerifiedSource?.sourceDateText !== expected.latestVerifiedSource?.sourceDateText ||
            followUp.latestVerifiedSource?.checkedAt !== expected.latestVerifiedSource?.checkedAt ||
            followUp.latestSandboxHandoff?.id !== ref || followUp.latestSandboxHandoff?.status !== "ACKED_SANDBOX" ||
            followUp.latestSandboxHandoff.receipt?.receivedAt !== expected.latestSandboxHandoff?.receipt?.receivedAt) {
            throw new Error("REPLAY_FOLLOW_UP_MISMATCH");
          }
          console.log("ALERT REPLAY · reminder, reviewed source and original sandbox acknowledgement recovered");
        }
      }
      console.log(status);
    }
    else if (operation === "request" && id && ref && ["GET", "POST", "PATCH"].includes(id)) {
      console.log(await client.request(ref, { method: id, body: output ? JSON.parse(output) : undefined, version: version ? Number(version) : undefined }));
    } else throw new Error("INVALID_COMMAND");
  } else console.log(usage);
} catch (error) {
  console.error(error instanceof ApiError ? error.status + " " + error.code : error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "DESK_COMMAND_FAILED");
  process.exitCode = 1;
}

