/** Five sample files for the walkthrough, in practice mode only. Start `npm run desk:web`, then: node scripts/seed-parcels.mjs
 *  The guidance rates below are SAMPLE numbers, not gazette figures. */
const base = process.env.LIRA_DESK ?? "http://127.0.0.1:4310";
const login = async email => (await (await fetch(base + "/desk/login", { method: "POST", body: JSON.stringify({ email, password: "fixture-local-password-only" }) })).json()).token;
const operator = await login("demo-operator@lira.invalid");
async function call(path, body, version) {
  const response = await fetch(base + "/v1/orgs/lira-demo" + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + operator,
    ...(body ? { "content-type": "application/json", "idempotency-key": crypto.randomUUID() } : {}), ...(version ? { "if-match": '"v' + version + '"' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const json = await response.json();
  if (!response.ok) throw new Error(path + " " + JSON.stringify(json));
  return json;
}
const extent = (acres, guntas) => ({ acres, guntas, annas: 0 });
const files = [
  { name: "Mandya, clean canal land", rtc: extent(2, 20), akar: extent(2, 20), rate: 1800000, ratio: 1.35, comps: 4, water: "CANAL_PERENNIAL", keys: ["1", "1", "1"] },
  { name: "Tumakuru, one sister not reached", rtc: extent(3, 10), akar: extent(3, 10), rate: 800000, ratio: 1.025, comps: 2, water: "BOREWELL", keys: ["1", "1", null], kharabA: 5, hissa: false, loan: 150000 },
  { name: "Kalaburagi, records disagree", rtc: extent(4, 0), akar: extent(3, 20), rate: 540000, ratio: null, comps: 0, water: "RAINFED", keys: ["1", "1", "1"], kharabA: 4, kharabB: 12 },
  { name: "Kolar, granted land", rtc: extent(1, 30), akar: extent(1, 30), rate: 1600000, ratio: 0.9518, comps: 3, water: "CANAL_PERENNIAL", keys: ["1", "1", "1"], ptcl: true },
  { name: "Hassan, a sister objects", rtc: extent(2, 0), akar: extent(2, 0), rate: 900000, ratio: null, comps: 0, water: "TANK", keys: ["1", "3", "1"] },
];
for (const [index, file] of files.entries()) {
  const made = await call("/cases", { goal: "inherit", locale: "kn", locality: "ka-demo", purpose: "ADVICE_AND_SANDBOX", consentVersion: "demo-v1" });
  const path = "/cases/" + made.id;
  const version = async () => (await call(path + "/readiness")).version;
  const post = async (suffix, body = {}) => call(path + suffix, body, await version());
  await post("/family/intake", { deceasedSex: "M", people: ["H1", "H2", "H3"].map((token, i) => ({ token, kin: "CHILD", sex: i ? "F" : "M", alive: "ALIVE", label: "child", minor: false, isApplicant: i === 0, language: "kn", ownPhone: true, elderly: false })) });
  await post("/family/answers", { religion: "HINDU" });
  const people = (await call(path + "/persons")).items;
  for (const [i, person] of people.entries()) await post("/persons/" + person.id + "/contacts", { kind: "MOBILE", value: "98450" + index + "00" + (i + 1) + "1", source: "HEIR_SELF" });
  await post("/rules/run");
  for (const [i, person] of people.entries()) {
    const second = file.keys[i];
    if (second === null) continue;
    const started = await post("/persons/" + person.id + "/simulate-call");
    // Accept, answer both questions, confirm the read-back.
    for (const digits of ["1", second === "3" ? "3" : "1", "1", "1"]) await call(path + "/simulate-step", { attemptToken: started.attemptToken, digits });
  }
  await post("/spatial", { rtcGross: file.rtc, akarbandGross: file.akar, kharabAGuntas: file.kharabA ?? 0, kharabBGuntas: file.kharabB ?? 0, hissaDemarcated: file.hissa ?? true, multiOwner: true,
    soilClass: "WET", irrigation: file.water, roadAccess: "VILLAGE_TAR", ptclGrantFlag: file.ptcl ?? false, col11EncumbranceInr: file.loan ?? 0, col12CultivatorMismatch: false });
  await post("/price", { guidancePerAcreInr: file.rate, guidanceSource: "SAMPLE number for practice, not a gazette rate", localCompRatio: file.ratio, nComps: file.comps });
  console.log(made.id.slice(0, 8), file.name);
}
