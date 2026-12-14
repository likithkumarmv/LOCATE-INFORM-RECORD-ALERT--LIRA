/** Run the already-provisioned fixture project without creating staff or emailing password links. */
import { deleteApp } from "firebase-admin/app";
import { firebaseServices } from "../packages/firebase/admin.js";
import { loadConfig } from "../apps/api/config.js";
import { createDesk } from "../apps/desk-web/server.js";
import { firebaseAccounts } from "../apps/desk-web/accounts.js";
const config = loadConfig();
if (config.mode !== "HOSTED_FIXTURE") throw new Error("Live demo requires fixture-only hosting mode");
const firebase = firebaseServices(config.projectId, false);
const accounts = firebaseAccounts(firebase.auth, process.env.LIRA_FIREBASE_WEB_API_KEY ?? "");
const desk = await createDesk({ config, store: firebase.store, auth: firebase.tokenAuth, accounts });
const port = Number(process.env.LIRA_DESK_WEB_PORT ?? "4310");
desk.server.listen(port, "127.0.0.1", () => console.log("Fixture desk running on loopback port " + port + "; use the configured HTTPS tunnel"));
const stop = () => { void desk.close().then(() => deleteApp(firebase.app)); };
process.once("SIGINT", stop); process.once("SIGTERM", stop);
