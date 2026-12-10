import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildApp } from "../apps/api/app.js";
import { loadConfig } from "../apps/api/config.js";
import { absentPhrases, otherStatePhrases, retrievalQuestions } from "../fixtures/official-source-benchmark.js";
import { MemoryStore } from "../packages/firebase/store.js";
import officialSources from "../packs/south-india-sources.json" with { type: "json" };

const phase = process.argv[2] ?? "run";
assert.match(phase, /^[a-z][a-z0-9-]{0,30}$/);
const corpus = join("artifacts", "south-india-corpus");
const rawManifest = await readFile(join(corpus, "manifest.json"), "utf8");
type Source = { id: string; url: string; jurisdiction: string; kind: string; status: string; indexedSegments?: number; sha256?: string };
const manifest = JSON.parse(rawManifest) as { fetchedAt: string; sources: Source[] };
const officialById = new Map((officialSources as [string, string, string, string][])
  .map(([id, state, kind, url]) => [id, { state, kind, url }]));
const snapshots = new Map(manifest.sources.map(row => [row.id, row]));
const config = loadConfig({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" });
const app = await buildApp({
  config, store: new MemoryStore(), rate: 500,
  auth: { async verify() { throw new Error("The public source route must not require authentication"); } },
});
type Corpus = {
  sources: { id: string; status: string; indexedSegments: number }[];
  matches: { id: string; sourceUrl: string; kind: string; status: string }[];
};

async function query(state: string, text = "") {
  const params = new URLSearchParams({ goal: "inherit" });
  if (text) params.set("q", text);
  const result = await app.inject("/v1/public/land-law/" + state + "?" + params);
  assert.equal(result.statusCode, 200, result.body);
  const body = result.json() as { corpus: Corpus };
  for (const match of body.corpus.matches) {
    const source = officialById.get(match.id);
    assert(source && source.state === state && match.kind === source.kind, "Citation must use the requested jurisdiction and known source");
    assert.equal(match.sourceUrl.split("#")[0], source.url);
    assert.equal(match.status, snapshots.get(match.id)?.status, "Citation must expose the collection status");
  }
  return body.corpus;
}

type Category = "source-integrity" | "citation-top-3" | "absent-literal" | "out-of-corpus";
const grades: { category: Category; state: string; test: string; expected: string; actual: unknown; pass: boolean; latencyMs: number }[] = [];
async function grade(category: Category, state: string, test: string, expected: string, run: () => Promise<{ pass: boolean; actual: unknown }>) {
  const start = performance.now();
  try {
    grades.push({ category, state, test, expected, ...await run(), latencyMs: Math.round(performance.now() - start) });
  } catch (error) {
    grades.push({ category, state, test, expected, actual: String(error), pass: false, latencyMs: Math.round(performance.now() - start) });
  }
}

try {
  for (const [id, { state, kind, url }] of officialById) {
    await grade("source-integrity", state, id, "Official URL, matching index status and verified segment count", async () => {
      const row = snapshots.get(id);
      assert(row, "No collection attempt for this source");
      assert.equal(row.url, url);
      assert.equal(row.kind, kind);
      assert.equal(row.jurisdiction, state);
      assert.match(new URL(url).hostname, /\.(gov|nic)\.in$/);
      const count = row.indexedSegments ?? 0;
      if (count) {
        assert.match(row.sha256 ?? "", /^[a-f0-9]{64}$/);
        const pages = JSON.parse(await readFile(join(corpus, id + "-" + row.sha256 + ".json"), "utf8")) as string[];
        assert.equal(pages.filter(page => page.trim()).length, count);
      }
      const result = await query(state);
      assert.deepEqual(result.matches, []);
      assert.deepEqual(result.sources.find(source => source.id === id), { id, status: row.status, indexedSegments: count });
      return { pass: true, actual: { status: row.status, indexedSegments: count } };
    });
  }
  for (const { id, queries } of retrievalQuestions) {
    const source = officialById.get(id);
    assert(source, id);
    for (const entry of queries) {
      const [question, page] = typeof entry === "string" ? [entry, undefined] : entry;
      const expected = page ? source.url + "#page=" + page : source.url;
      await grade("citation-top-3", source.state, question, expected, async () => {
        const hits = (await query(source.state, question)).matches;
        return { pass: hits.slice(0, 3).some(hit => hit.id === id && hit.sourceUrl === expected), actual: hits.map(hit => hit.sourceUrl) };
      });
    }
  }
  for (const [state, otherPhrase] of Object.entries(otherStatePhrases)) {
    for (const question of [...absentPhrases, 'Where do I find "' + otherPhrase + '" land records?']) {
      await grade("absent-literal", state, question, "Zero citations", async () => {
        const hits = (await query(state, question)).matches;
        return { pass: !hits.length, actual: hits.map(hit => hit.sourceUrl) };
      });
    }
    for (const question of [
      "How do I renew my seafarer passport endorsement?",
      "Can I get an interplanetary condominium inspection licence for land?",
    ]) {
      await grade("out-of-corpus", state, question, "Zero citations", async () => {
        const hits = (await query(state, question)).matches;
        return { pass: !hits.length, actual: hits.map(hit => hit.sourceUrl) };
      });
    }
  }
} finally {
  await app.close();
}

const total = grades.length;
const passed = grades.filter(test => test.pass).length;
const scores = Object.fromEntries([...new Set(grades.map(test => test.category))].map(category => {
  const bucket = grades.filter(test => test.category === category);
  return [category, { passed: bucket.filter(test => test.pass).length, total: bucket.length }];
}));
const output = join("artifacts", "benchmark");
await mkdir(output, { recursive: true });
await writeFile(join(output, "official-sources-" + phase + ".json"), JSON.stringify({
  corpusFetchedAt: manifest.fetchedAt, corpusHash: createHash("sha256").update(rawManifest).digest("hex"),
  total, passed, scores, grades,
}, null, 2));
console.log(phase + " " + passed + "/" + total);
console.table(scores);
process.exitCode = passed === total ? 0 : 1;
