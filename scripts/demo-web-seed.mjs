import { randomInt, randomUUID } from "node:crypto";

// Only the local emulator exposes the practice flag. Every value below is fictional.
const port = Number(process.env.LIRA_DESK_WEB_PORT ?? "4310");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid local desk port");
const origin = `http://127.0.0.1:${port}`;
const password = "fixture-local-password-only";
const sessions = {};

async function login(role) {
  const response = await fetch(origin + "/desk/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: `demo-${role}@lira.invalid`, password }),
  });
  if (!response.ok) throw new Error(`Demo ${role} login failed (${response.status})`);
  const session = await response.json();
  if (!session.practice || session.calling !== "simulated") throw new Error("The demo requires the local emulator and simulated calls");
  sessions[role] = session.token;
}

async function request(role, path, body, version) {
  const response = await fetch(origin + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${sessions[role]}`, ...(body === undefined ? {} : {
      "content-type": "application/json", "idempotency-key": randomUUID(),
      ...(version === undefined ? {} : { "if-match": `"v${version}"` }),
    }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${JSON.stringify(result)}`);
  return result;
}

for (const role of ["operator", "admin", "central"]) await login(role);
const org = "/v1/orgs/lira-demo";
const made = await request("operator", org + "/cases", { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" });
const path = `${org}/cases/${made.id}`;
const version = async () => (await request("operator", path + "/readiness")).version;
await request("admin", path + "/assign", { staff: ["demo-operator", "demo-reviewer"] }, made.version);
const person = (token, sex, isApplicant = false) => ({ token, kin: "CHILD", sex, alive: "ALIVE", label: "child", minor: false, isApplicant, language: "kn", ownPhone: true, elderly: false });
await request("operator", path + "/family/intake", { deceasedSex: "M", people: [person("H1", "M", true), person("H2", "F"), person("H3", "M")] }, await version());
await request("operator", path + "/family/answers", { religion: "HINDU" }, await version());
await request("operator", path + "/rules/run", {}, await version());
const people = (await request("operator", path + "/persons")).items;
const phonePrefix = "984" + String(randomInt(0, 1_000_000)).padStart(6, "0");
for (const [token, number] of [["H1", phonePrefix + "1"], ["H2", phonePrefix + "2"], ["H3", phonePrefix + "3"]]) {
  const heir = people.find(row => row.displayToken === token);
  await request("operator", `${path}/persons/${heir.id}/contacts`, { kind: "MOBILE", value: number, source: "HEIR_SELF" }, await version());
}
const extent = (acres, guntas) => ({ acres, guntas, annas: 0 });
await request("operator", path + "/spatial", { rtcGross: extent(2, 0), akarbandGross: extent(1, 30), kharabAGuntas: 0, kharabBGuntas: 0,
  hissaDemarcated: false, multiOwner: true, soilClass: "DRY", irrigation: "RAINFED", roadAccess: "VILLAGE_TAR", ptclGrantFlag: false,
  col11EncumbranceInr: 0, col12CultivatorMismatch: false }, await version());
await request("operator", path + "/price", { guidancePerAcreInr: 500000, guidanceSource: "FICTIONAL demo rate", sales: [] }, await version());
await request("central", path + "/price/approve", { guidancePerAcreInr: 500000 }, await version());
await request("operator", path + "/outreach/start", {}, await version());
await request("operator", "/desk/calls", {});
const missing = people.find(row => row.displayToken === "H3");
await request("operator", `${path}/persons/${missing.id}/not-reached`, {}, await version());
const decision = await request("central", `${path}/persons/${missing.id}/not-reached`, {}, await version());
const currentPeople = (await request("operator", path + "/persons")).items;
if (decision.status !== "NOT_REACHED_APPLIED" || currentPeople.find(row => row.displayToken === "H3")?.contactStatus !== "NOT_REACHED_NOT_INFORMED") {
  throw new Error("The two-person not-reached decision was not applied");
}
const land = await request("operator", path + "/upgrades");
const readiness = await request("operator", path + "/readiness");
if (!land.reconciliation.requiresDurasti || land.valuationAbstention !== "NO_COMPARABLES" || readiness.state !== "INCOMPLETE") throw new Error("Demo case did not reach its expected state");
console.log(`Fictional demo case ready. Sign in as demo-operator@lira.invalid and open ${origin}/#/case/${made.id}/land`);
