import { writeFile } from "node:fs/promises";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { MemoryStore } from "../packages/firebase/store.js";
const config = loadConfig({ FIREBASE_PROJECT_ID: "demo-lira", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const app = await buildApp({ config, store: new MemoryStore(), auth: { verify: async () => { throw new Error("OpenAPI only"); } } });
try {
  const schema = app.swagger();
  await writeFile("packages/contracts/openapi.json", JSON.stringify(schema, null, 2) + "\n");
  console.log("Generated OpenAPI route paths:", "paths" in schema ? Object.keys(schema.paths ?? {}).length : 0);
} finally { await app.close(); }

