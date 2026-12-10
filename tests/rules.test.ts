import assert from "node:assert/strict";
import { test } from "node:test";
import { demoEmail, demoOrg, demoPassword } from "../fixtures/seed.js";
import { signIn } from "../apps/desk-cli/client.js";

test("T10/B01 default-deny Firestore Rules for anonymous and signed-in direct clients", async () => {
  const endpoint = "http://" + process.env.FIRESTORE_EMULATOR_HOST + "/v1/projects/demo-lira/databases/(default)/documents";
  const token = await signIn(process.env.FIREBASE_AUTH_EMULATOR_HOST!, demoEmail("operator"), demoPassword);
  for (const headers of [{}, { authorization: "Bearer " + token }]) {
    const path = endpoint + "/orgs/" + demoOrg + "/cases/synthetic-01";
    const get = await fetch(path, { headers: headers as Record<string, string> });
    assert.equal(get.status, 403, await get.text());
    const list = await fetch(endpoint + "/orgs/" + demoOrg + "/cases", { headers: headers as Record<string, string> });
    assert.equal(list.status, 403, await list.text());
    const patch = await fetch(path, { method: "PATCH", headers: { ...headers, "content-type": "application/json" } as Record<string, string>,
      body: JSON.stringify({ fields: { elevated: { booleanValue: true } } }) });
    assert.equal(patch.status, 403, await patch.text());
  }
});

