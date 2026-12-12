import { deleteApp } from "firebase-admin/app";
import type { Auth } from "firebase-admin/auth";
import { firebaseServices, type FirestoreStore } from "../packages/firebase/admin.js";
import { loadConfig } from "../apps/api/config.js";
import { orgPath } from "../apps/api/core.js";
import type { CaseInput, CaseRecord, Comparable, Fact, Member, Source } from "../packages/contracts/model.js";
import { reviewFact, stageFor } from "../packages/domain/policy.js";
import { demoHelp, fixturePack } from "../packs/karnataka.js";
import { fixtureSource, syntheticCorpus } from "./corpus.js";

export const demoOrg = "lira-demo";
export const demoPassword = "fixture-local-password-only";
export const demoActors = {
  operator: { uid: "demo-operator", role: "OPERATOR" },
  reviewer: { uid: "demo-reviewer", role: "REVIEWER" },
  admin: { uid: "demo-admin", role: "ADMIN" },
  publisher: { uid: "demo-publisher", role: "PACK_PUBLISHER" },
  packReviewer: { uid: "demo-pack-reviewer", role: "PACK_REVIEWER" },
  receiver: { uid: "demo-office", role: "MOCK_RECEIVER" },
  outside: { uid: "demo-other", role: "OPERATOR" },
  revoked: { uid: "demo-revoked", role: "OPERATOR" },
} as const;
export type Person = keyof typeof demoActors;
export const demoEmail = (actor: Person) => demoActors[actor].uid + "@lira.invalid";

export async function seed(store: FirestoreStore, auth: Auth, now: string, password: string | null = demoPassword, sampleCases = true) {
  const day = now.slice(0, 10);
  const earlier = new Date(Date.parse(now) - 86_400_000).toISOString().slice(0, 10);
  const later = new Date(Date.parse(now) + 365 * 86_400_000).toISOString().slice(0, 10);
  const pack = fixturePack(earlier, later);
  const expired = { ...pack, locality: "ka-closed", version: "ka-closed-v1", validUntil: "2023-01-03", validFrom: "2022-01-04", checkedOn: "2022-12-01" };
  const base = orgPath(demoOrg);
  // No password, no shared accounts.
  for (const actor of password === null ? [] : Object.keys(demoActors) as Person[]) {
    const info = demoActors[actor];
    const update = { email: demoEmail(actor), emailVerified: true, password: password!, disabled: false };
    try { await auth.createUser({ uid: info.uid, ...update }); }
    catch (error) {
      if ((error as { code?: string }).code !== "auth/uid-already-exists") throw error;
      await auth.updateUser(info.uid, update);
    }
    const org = actor === "outside" ? orgPath("other-org") : base;
    await store.transaction(async tx => {
      tx.put(org + "/members/" + info.uid, { ...info, active: actor !== "revoked" } satisfies Member);
    });
  }
  await store.transaction(async tx => {
    for (const policy of [pack, expired]) {
      tx.put(base + "/packs/" + policy.locality, { id: policy.locality, version: policy.version });
      tx.put(base + "/packs/" + policy.locality + "/versions/" + policy.version, policy);
    }
    tx.put(base + "/publicHelp/standard", demoHelp);
  });

  // An online project starts with an empty case list.
  for (const fixture of sampleCases ? syntheticCorpus : []) {
    await store.transaction(async tx => {
      const path = base + "/cases/" + fixture.id;
      if (await tx.get(path) || await tx.get(base + "/tombstones/" + fixture.id)) return;
      const input: CaseInput = { goal: fixture.goal, locality: fixture.locality, locale: fixture.locale, consentVersion: "fixture-consent-v1",
        purpose: fixture.scenario === "unsafe-channel" ? "ADVICE" : "ADVICE_AND_SANDBOX",
        ...(fixture.goal === "borrow" ? { lenderCode: "DEMO-COOP" } : {}) };
      const sources: Source[] = [], facts: Fact[] = [], comparables: Comparable[] = [];
      const names = fixture.scenario === "no-source" ? [] :
        fixture.scenario === "stale-source" ? ["stale-rtc-v1"] : [fixture.goal === "inherit" ? "rtc-deceased-holder-v1" : "rtc-clean-v1", ...(
          fixture.goal === "inherit" ? [fixture.scenario === "parcel-conflict" ? "mutation-conflict-v1" : "mutation-clean-v1", "relationship-v1"] :
            fixture.goal === "sell" ? ["deed-v1", "encumbrance-v1", "sketch-v1", ...(fixture.scenario === "parcel-conflict" ? ["mutation-conflict-v1"] : [])] :
              ["encumbrance-v1", ...(fixture.scenario === "parcel-conflict" ? ["mutation-conflict-v1"] : [])]
        )];
      for (const fixtureId of names) {
        const id = fixture.id + "-" + fixtureId;
        const entry = fixtureSource(fixtureId, day, id)!;
        sources.push({ ...entry.input, id, pages: 1, observedAt: now, checkedAt: now, assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY" });
        for (const candidate of entry.candidates) facts.push(reviewFact({ ...candidate,
          state: candidate.fieldCode === "RELATIONSHIP" ? "DECLARED_ONLY" : "CONFIRMED_FROM_SOURCE" },
        demoActors.reviewer.uid, id + "-" + candidate.fieldCode, now));
      }
      if (fixture.goal === "borrow" && names.length && fixture.scenario !== "stale-source") {
        const rates = fixture.scenario === "missing-comparables" ? [980_000, 1_000_000, 1_060_000] : [980_000, 1_000_000, 1_040_000, 1_080_000, 1_120_000];
        for (const [index, rate] of rates.entries()) {
          const ref = fixture.id + "-sale-" + index;
          sources.push({ id: ref, kind: "SALE_COMPARABLE", issuer: "Fictional Completed Sale Register", version: "1",
            issuedOn: earlier, dateText: earlier, reference: ref, pages: 1, observedAt: now, checkedAt: now,
            assurance: "FIXTURE_ONLY", custody: "STRUCTURED_ONLY" });
          comparables.push({ id: ref, sourceId: ref, group: "sample-group-" + (index % 2), locality: input.locality,
            landType: "AGRICULTURAL", transactionRef: ref, completedOn: earlier, considerationPaise: String(rate * 100),
            extent: "1 acre", saleKind: "COMPLETED", related: false, reason: "FIXTURE_REVIEWED", state: "INCLUDED", reviewedBy: demoActors.reviewer.uid });
        }
      }
      const material = { input, packVersion: fixture.locality === pack.locality ? pack.version : expired.version, sources, facts, comparables, valuationId: null };
      const row: CaseRecord = { id: fixture.id, assigned: [demoActors.operator.uid, demoActors.reviewer.uid],
        version: 1, revision: 1, stage: stageFor(material, fixture.locality === pack.locality ? pack : undefined, now),
        material, legalHold: false, createdAt: now, updatedAt: now };
      tx.create(path, row);
      tx.create(path + "/revisions/1", { id: "1", revision: 1, version: 1, snapshot: material, createdAt: now });
      for (const source of sources) tx.create(path + "/sources/" + source.id, source);
      for (const fact of facts) tx.create(path + "/facts/" + fact.id, fact);
      for (const comparable of comparables) tx.create(path + "/comparables/" + comparable.id + "-1", comparable);
    });
  }
}

if (process.argv.includes("--seed")) {
  const config = loadConfig();
  if (config.mode !== "EMULATOR") throw new Error("Seed requires local demo-lira");
  const service = firebaseServices(config.projectId, true);
  try {
    await seed(service.store, service.auth, new Date().toISOString(), demoPassword, process.env.LIRA_SEED_CASES !== "false");
    console.log("Seeded policy packs, staff seats" + (process.env.LIRA_SEED_CASES === "false" ? "." : " and 30 sample cases."));
  } finally { await deleteApp(service.app); }
}

