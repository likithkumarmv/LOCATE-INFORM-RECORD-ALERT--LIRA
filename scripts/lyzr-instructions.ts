/** Writes docs/LYZR_UPGRADE_AGENTS.md with the exact answer schema the server checks. Run: npx tsx scripts/lyzr-instructions.ts */
import { writeFileSync } from "node:fs";
import { upgradeAgentKeys, upgradeOutputs, type UpgradeAgentKey } from "../packages/contracts/upgradeAgents.js";

const common = "Work only from the tokens and codes in the message (H1, H2, DOC_1); never invent names. Never decide ownership or shares, never calculate a deadline, never mention OTP, Aadhaar or payments to anyone. You only suggest; a person decides.";
const agents: Record<UpgradeAgentKey, { name: string; role: string; kb: boolean; task: string }> = {
  doc_crosschecker: { name: "lira_doc_rtc_crosschecker", role: "Check record extracts against the declared family.", kb: false, task: "Compare ocrDocuments with declaredHeirs. Report people not declared, RTC column warnings and signs of tampering." },
  gap_audit: { name: "lira_statutory_gap_finder", role: "Find family branches, questions and records that may be missing.", kb: true, task: "Use the personal law, warnings and family tokens. Suggest questions for the desk and records to collect. Cite knowledge base file names." },
  voice_triage: { name: "lira_kannada_voice_triage", role: "Sort a heir's spoken answer for a human reviewer.", kb: false, task: "Classify the transcript. Quote short phrases. Set coercionAlert if there is fear or pressure. Never mark anyone confirmed." },
  bank_objector: { name: "lira_vao_bank_objector", role: "Act as a strict village officer and a strict bank advocate.", kb: true, task: "List every reason the file could be rejected, with the fix. Never compute a price." },
  price_narrator: { name: "lira_valuation_credit_narrator", role: "Explain figures the server already computed.", kb: true, task: "Explain the given figures to a farming family and a branch manager. Never change, add or recompute a rupee figure. If hardBlock is true, state that everything is blocked and write no figure." },
  resolution_guide: { name: "lira_bilingual_explainer_resolution", role: "Explain the file's state and the fair next step.", kb: true, task: "Follow mediationEligible exactly: if false, point to DLSA legal aid or an AC appeal, never mediation." },
  missing_heir: { name: "lira_missing_heir", role: "Read what a family member said and list every relative it speaks of.", kb: false,
    task: "statement is free text in English or Kannada. speaker says how the speaker is related to the person who died. For every relative mentioned, directly or indirectly, give their relation to the PERSON WHO DIED (not to the speaker), sex, whether said to be dead, and quote the exact words from the statement, unchanged. Do not list the speaker. Do not guess people who are not mentioned." },
  case_planner: { name: "lira_case_planner", role: "Plan the next lawful steps for one land file and choose which specialists to consult.", kb: true, task: "allowedSteps were decided by fixed rules. Explain each in one plain sentence, in English and Kannada. Use only codes from allowedSteps; keep STEP_LEGAL_AID, STEP_MEDIATE and STEP_CLEAR_DEFECT first and in the given order. In consult, name at most two specialists whose check would help this file most." },
};
let out = "# Upgrade agents for Lyzr Studio\n\nCreate each with temperature 0.1 and **memory and tools off**. Attach the knowledge base (the files in `rag-kb/`) where marked. Put each agent's ID in the setting shown.\n";
for (const key of upgradeAgentKeys) {
  const a = agents[key];
  out += "\n## " + a.name + "\n\nSetting: `LIRA_LYZR_AGENT_" + key.toUpperCase() + "` · Knowledge base: " + (a.kb ? "yes" : "no") + "\n\nRole:\n\n```text\n" + a.role + "\n```\n\nInstructions:\n\n```text\n"
    + a.task + " " + common + "\n\nAnswer with one JSON object only: no prose, no code fence, no extra fields. It must match this JSON Schema.\n" + JSON.stringify(upgradeOutputs[key]) + "\n```\n";
}
writeFileSync("docs/LYZR_UPGRADE_AGENTS.md", out);
console.log("written docs/LYZR_UPGRADE_AGENTS.md");
