import { LiRAError } from "../../../packages/contracts/errors.js";

export interface Neo4jSettings { uri: string; user: string; password: string; database: string }
export interface GraphPerson { token: string; kin: string; alive: string; parent?: string }

/** Neo4j Aura's HTTPS query API. Only tokens and codes are ever sent: no name, number or case id. */
export async function syncFamily(settings: Neo4jSettings, caseToken: string, people: GraphPerson[], request: typeof fetch = fetch) {
  const url = "https://" + settings.uri.replace(/^[a-z0-9+]+:\/\//, "").replace(/\/.*$/, "") + "/db/" + encodeURIComponent(settings.database) + "/query/v2";
  const run = async (statement: string, parameters: object) => {
    const response = await request(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", accept: "application/json", authorization: "Basic " + Buffer.from(settings.user + ":" + settings.password).toString("base64") },
      body: JSON.stringify({ statement, parameters }) }).catch(() => undefined);
    const body = response?.ok ? await response.json() as { data?: { values: unknown[][] }; errors?: unknown[] } : undefined;
    if (!body || body.errors?.length) throw new LiRAError(503, "GRAPH_UNAVAILABLE");
    return body.data?.values ?? [];
  };
  // One statement, so a failure never leaves half a family behind. Only this file's circles are replaced.
  await run(`OPTIONAL MATCH (old:Person {case: $case}) DETACH DELETE old
    WITH count(*) AS removed
    CREATE (dead:Person {case: $case, token: 'DECEASED', name: 'DECEASED'})
    WITH dead
    UNWIND $people AS row
    CREATE (p:Person {case: $case, token: row.token, name: row.token, kin: row.kin, alive: row.alive})
    WITH dead, collect({node: p, parent: row.parent}) AS made
    UNWIND made AS item
    WITH dead, made, item.node AS child, [other IN made WHERE other.node.token = item.parent | other.node] AS parents
    FOREACH (up IN parents | CREATE (child)-[:CHILD_OF]->(up))
    FOREACH (ignored IN CASE WHEN size(parents) = 0 THEN [1] ELSE [] END | CREATE (child)-[:HEIR_OF]->(dead))`, { case: caseToken, people });
  // The question a graph answers well: who inherits through a parent who has died?
  const through = await run(`MATCH (heir:Person {case: $case})-[:CHILD_OF*1..4]->(parent:Person) WHERE parent.alive <> 'ALIVE' RETURN DISTINCT heir.token ORDER BY heir.token`, { case: caseToken });
  return { people: people.length, throughDeceased: through.map(row => String(row[0])) };
}
