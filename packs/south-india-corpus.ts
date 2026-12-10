import { readFile } from "node:fs/promises";
import { join } from "node:path";
import officialSources from "./south-india-sources.json" with { type: "json" };

const corpusPath = join("artifacts", "south-india-corpus");

type CollectionRow = { id: string; url: string; status: string; sha256?: string; indexedSegments?: number };

const commonWords = new Set((
  "a about after all am an and any are as at be before both by can could did do does find for from get " +
  "had has have how i if in is it made me my of on or our same see so than that the their them there " +
  "these they this to up use was were what when where which who will with would you your"
).split(" "));

function words(text: string) {
  const normalized = text.normalize("NFKC").toLowerCase().replace(/\b(?:[a-z]\.)+[a-z]\b/g, initials => initials.replaceAll(".", ""));
  return (normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(word => {
    if (commonWords.has(word)) return word;
    if (/^[a-z]{3,}ies$/.test(word)) return word.slice(0, -3) + "y";
    if (/^[a-z]{3,}[^suia]s$/.test(word)) return word.slice(0, -1);
    return word;
  });
}

async function readJson<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(join(corpusPath, name), "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function searchSouthIndiaCorpus(jurisdiction: string, query: string) {
  const directory = officialSources.filter(([, state]) => state === jurisdiction);
  const manifest = directory.length ? await readJson<{ sources: CollectionRow[] }>("manifest.json") : null;
  const plainQuery = query.replace(/[“”]/g, '"');
  const phrases = [...plainQuery.matchAll(/"([^"]+)"/g)].map(([, phrase]) => words(phrase!).join(" ")).filter(Boolean);
  const terms = [...new Set(words(plainQuery).filter(word => !commonWords.has(word) && (word.length > 1 || /^\d$/.test(word))))];
  const results = await Promise.all(directory.map(async ([id, , kind, url]) => {
    const row = manifest?.sources.find(source => source.id === id && source.url === url);
    const collection = { id, status: row?.status ?? "UNCOLLECTED", indexedSegments: row?.indexedSegments ?? 0 };
    const digest = row?.sha256;
    if (!row || !(terms.length || phrases.length) || !collection.indexedSegments || !digest || !/^[a-f0-9]{64}$/.test(digest)) {
      return { collection, pages: [] };
    }
    const pages = await readJson<string[]>(`${id}-${digest}.json`);
    if (!pages) return { collection: { id, status: "INDEX_MISSING", indexedSegments: 0 }, pages: [] };
    return { collection, pages: pages.flatMap((page, index) => {
      if (!page.trim()) return [];
      const tokens = words(page);
      const sourceUrl = row.status === "HTML_SERVICE_PAGE" ? url : `${url}#page=${index + 1}`;
      return [{ citation: { id, kind, sourceUrl, status: row.status }, tokens: new Set(tokens), text: " " + tokens.join(" ") + " " }];
    }) };
  }));
  const pages = results.flatMap(result => result.pages);
  const weightedTerms = terms.map(term => {
    const occurrences = pages.filter(page => page.tokens.has(term)).length;
    return { term, weight: 1 + Math.log((pages.length + 1) / (occurrences + 1)) };
  });
  const queryWeight = weightedTerms.reduce((sum, { weight }) => sum + weight, 0);
  const pairs = terms.slice(1).map((term, index) => " " + terms[index] + " " + term + " ");
  const matches = pages.flatMap(page => {
    if (phrases.some(phrase => !page.text.includes(" " + phrase + " "))) return [];
    const coverage = weightedTerms.reduce((sum, { term, weight }) => sum + (page.tokens.has(term) ? weight : 0), 0);
    if (!phrases.length && coverage < queryWeight * 0.4) return [];
    const phraseBonus = pairs.filter(pair => page.text.includes(pair)).length;
    return [{ ...page.citation, score: coverage + phraseBonus }];
  });
  return {
    sources: results.map(({ collection }) => collection),
    matches: matches.sort((a, b) => b.score - a.score).slice(0, 10)
      .map(({ score: _score, ...match }) => { void _score; return match; }),
  };
}
