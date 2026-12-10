import { createHash } from "node:crypto";
import { Client, signIn } from "../desk-cli/client.js";
import { demoEmail, demoOrg, demoPassword } from "../../fixtures/seed.js";

export const receiptKey = (id: string) => "sandbox-" + createHash("sha256").update(JSON.stringify(["sandbox-receipt-v1", id])).digest("hex").slice(0, 40);
interface Task { actionId: string; questionCode: string }
export async function pullAndAck(client: Client, org: string) {
  const path = "/v1/orgs/" + encodeURIComponent(org) + "/sandbox/inbox";
  let cursor: string | null = null;
  const receipts: { actionId: string; status: string; receiptKey?: string }[] = [];
  for (let page = 0; page < 5; page++) {
    const result: { items: Task[]; cursor: string | null } = await client.request(cursor ? path + "?cursor=" + encodeURIComponent(cursor) : path);
    for (const task of result.items) {
      const key = receiptKey(task.actionId);
      const response = await client.request<{ status: string; receiptKey?: string }>(path + "/" + task.actionId + "/ack",
        { method: "POST", key, body: { receiptKey: key } });
      receipts.push({ actionId: task.actionId, ...response });
    }
    cursor = result.cursor;
    if (!cursor) break;
  }
  return receipts;
}

if (process.argv.includes("--once")) {
  try {
    const demo = process.argv.includes("--demo");
    const token = demo ? await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "", demoEmail("receiver"), demoPassword)
      : process.env.LIRA_RECEIVER_ID_TOKEN;
    if (!token) throw new Error("RECEIVER_TOKEN_REQUIRED");
    const client = new Client(process.env.LIRA_API_URL ?? "http://127.0.0.1:4312", token);
    const results = await pullAndAck(client, process.env.LIRA_ORG ?? demoOrg);
    console.log(JSON.stringify({ kind: "MOCK_OFFICE_RUN", receipts: results }));
  } catch (error) {
    console.error(error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "MOCK_OFFICE_UNAVAILABLE");
    process.exitCode = 1;
  }
}

