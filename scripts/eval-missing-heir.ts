/**
 * What the AI adds over the word rules, on made-up statements. Rules always run; the Lyzr agent runs only when
 * LIRA_LYZR_AGENT_MISSING_HEIR and LIRA_LYZR_API_KEY are set, and each line then spends one call.
 * Run: node --env-file=.env --import tsx scripts/eval-missing-heir.ts
 */
import { randomUUID } from "node:crypto";
import { Value } from "@sinclair/typebox/value";
import { LyzrAgentTransport } from "../apps/api/ai/gateway.js";
import { upgradeOutputs } from "../packages/contracts/upgradeAgents.js";
import { read, type Mention } from "../packages/domain/missingHeir.js";

// Listed: one son, two daughters, all living; the second daughter is speaking. `extra` = someone else is spoken of.
const listed = [["H1", "M"], ["H2", "F"], ["H3", "F"]].map(([token, sex]) => ({ token: token!, kin: "CHILD", via: false, sex: sex!, alive: "ALIVE" }));
const cases: [text: string, extra: boolean][] = [
  ["My late sister's son lives in Pune.", true], ["There is another daughter who left long ago.", true], ["My father had a second wife in the next village.", true],
  ["The boy from my father's first marriage still comes at harvest.", true], ["Amma had one more before us, given away to relatives.", true],
  ["Kamala's children in Hubli should also be asked; Kamala was our eldest and is no more.", true], ["The one who went to Dubai never writes, but that land is partly his.", true],
  ["My brother and my sister agree with the list.", false], ["We three have farmed it since our father passed.", false], ["The survey was done last summer and the fence is broken.", false],
];
// Written before the matching was changed, and never used to tune it: this is the score worth quoting.
const fresh: [text: string, extra: boolean][] = [
  ["My brother's widow stays in the old house with her two girls.", true], ["Before she died my eldest sister left a boy with us.", true],
  ["Father also kept a woman in town and she has a child.", true], ["Our youngest was sent to a convent and we do not speak of her.", true],
  ["Ask Ramu too, he is father's blood.", true], ["Mother's signature is needed and she lives with me.", true],
  ["My sister and I went to the office yesterday.", false], ["The neighbour says the boundary stone was moved.", false],
  ["I paid the village officer for a copy.", false], ["My brother looks after the cattle.", false],
];

const key = process.env.LIRA_LYZR_API_KEY, agentId = process.env.LIRA_LYZR_AGENT_MISSING_HEIR;
const agent = key && agentId ? new LyzrAgentTransport(key) : undefined;
// Kannada, written after the rules; no word rule was changed to fit them.
const kannada: [text: string, extra: boolean][] = [
  ["ನನ್ನ ತೀರಿಹೋದ ಅಕ್ಕನ ಮಗ ಪುಣೆಯಲ್ಲಿದ್ದಾನೆ.", true], ["ಅಪ್ಪನಿಗೆ ಇನ್ನೊಂದು ಮದುವೆಯಿಂದ ಒಬ್ಬ ಹುಡುಗ ಇದ್ದಾನೆ.", true],
  ["ನಮ್ಮಲ್ಲಿ ದೊಡ್ಡವಳು ಈಗ ಇಲ್ಲ, ಅವಳ ಮಕ್ಕಳು ಹುಬ್ಬಳ್ಳಿಯಲ್ಲಿದ್ದಾರೆ.", true], ["ದುಬೈಗೆ ಹೋದವನಿಗೂ ಈ ಜಮೀನಿನಲ್ಲಿ ಪಾಲಿದೆ.", true],
  ["ಅಮ್ಮನ ಸಹಿ ಬೇಕು, ಅವರು ನನ್ನ ಜೊತೆ ಇದ್ದಾರೆ.", true], ["ನನ್ನ ಅಣ್ಣ ಮತ್ತು ತಂಗಿ ಪಟ್ಟಿಗೆ ಒಪ್ಪಿದ್ದಾರೆ.", false],
  ["ಕಳೆದ ಬೇಸಿಗೆಯಲ್ಲಿ ಸರ್ವೆ ಮಾಡಲಾಯಿತು.", false], ["ನಾನು ನಿನ್ನೆ ಕಚೇರಿಗೆ ಹೋಗಿದ್ದೆ.", false],
];
for (const [name, set] of [["Practice sentences", cases], ["Fresh sentences", fresh], ["Kannada sentences", kannada]] as const) {
const score = { rules: 0, both: 0 }, found = { rules: 0, both: 0 }, falsely = { rules: 0, both: 0 };
for (const [text, extra] of set) {
  let said: Mention[] = [];
  if (agent) try {
    const raw = await agent.chat({ agentKey: "missing_heir", agentId: agentId!, userId: "lira-eval", sessionId: randomUUID(),
      message: JSON.stringify({ statement: text, speaker: { relationToDeceased: "CHILD", sex: "F" } }) }, AbortSignal.timeout(30_000));
    const answer: unknown = JSON.parse(raw);
    if (Value.Check(upgradeOutputs.missing_heir, answer)) said = (answer as { mentions: Mention[] }).mentions;
    else console.log("  (answer refused: wrong shape)");
  } catch (error) { console.log("  (agent failed: " + (error as Error).message + ")"); }
  const byRules = read(text, [], listed, "H2").missing.length > 0, together = read(text, said, listed, "H2").missing.length > 0;
  score.rules += Number(byRules === extra); score.both += Number(together === extra);
  if (extra) { found.rules += Number(byRules); found.both += Number(together); } else { falsely.rules += Number(byRules); falsely.both += Number(together); }
  console.log((byRules === extra ? "ok  " : "MISS") + " rules | " + (agent ? (together === extra ? "ok  " : "MISS") + " with AI | " : "") + text);
}
const real = set.filter(row => row[1]).length, others = set.length - real;
console.log(name + ": flagging everything would score " + real + "/" + set.length + ".");
console.log("  rules alone " + score.rules + "/" + set.length + " · found " + found.rules + "/" + real + " · false alarms " + falsely.rules + "/" + others);
if (agent) console.log("  rules and AI " + score.both + "/" + set.length + " · found " + found.both + "/" + real + " · false alarms " + falsely.both + "/" + others);
}
