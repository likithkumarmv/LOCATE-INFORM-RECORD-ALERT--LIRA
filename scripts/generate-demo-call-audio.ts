/** Regenerate the fixed, fictional public call clips: python -m pip install edge-tts; npx tsx scripts/generate-demo-call-audio.ts */
import { execFile } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { callScript, familyLine } from "../apps/api/adapters/telephony/callScript.js";
import { demoCallPrompts } from "../frontend/src/demo-call-lines.js";

const run = promisify(execFile);
const root = resolve("frontend/public/audio/demo-call");
const voices = {
  en: "en-IN-NeerjaNeural",
  kn: "kn-IN-SapnaNeural",
  ta: "ta-IN-PallaviNeural",
  te: "te-IN-ShrutiNeural",
  mr: "mr-IN-AarohiNeural",
} as const;
const keys = [
  "OPENING_SAFETY_DPDP", "ITEM_ANYONE_MISSING", "ITEM_ANYONE_WRONG", "READBACK_CONFIRM",
  "CHECK_PRESS_2", "CHECK_PRESS_3", "CHECK_PRESS_4", "CHECK_PRESS_5", "CHECK_PRESS_6", "CHECK_PRESS_7",
  "NOT_CONFIRMED_GOODBYE", "CHANGE_PRESS_3", "CONSENT_RECORD_RETAIN_ALERT",
  "CLOSE_RECEIPT_AND_LEGAL_AID", "LATER_GOODBYE", "youSaid",
] as const;
type Language = keyof typeof voices;
const clips = (lang: Language) => {
  const script = callScript[lang];
  return [
    ...keys.map(key => ["call_" + key, script[key]] as const),
    ["call_FAMILY", familyLine(lang, { sons: 2, daughters: 1, spouses: 1, others: 0 })] as const,
    ...script.missing.map((text, index) => ["call_missing_" + index, text] as const),
    ...script.wrong.map((text, index) => ["call_wrong_" + index, text] as const),
  ];
};
async function generate(lang: Language, name: string, text: string) {
  const path = resolve(root, lang, name + ".mp3");
  if (await stat(path).then(info => info.size > 0, () => false)) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await run("python", ["-m", "edge_tts", "--voice", voices[lang], "--text", text, "--write-media", path], { timeout: 45_000 });
      if (await stat(path).then(info => info.size > 0, () => false)) return;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  throw new Error("No audio generated for " + lang + "/" + name);
}
const jobs = [
  ...(Object.keys(voices) as Language[]).flatMap(lang => clips(lang).map(([name, text]) => [lang, name, text] as const)),
  ...(["inherit", "sell", "borrow"] as const).flatMap(goal => (["en", "kn"] as const)
    .map(lang => [lang, "lab_" + goal, demoCallPrompts[goal][lang === "en" ? 0 : 1]] as const)),
];
for (const lang of Object.keys(voices)) await mkdir(resolve(root, lang), { recursive: true });
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++]!;
    await generate(...job);
  }
}));
console.log("Generated " + jobs.length + " public demo call clips.");
