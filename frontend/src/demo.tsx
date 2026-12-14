import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Brand, Icon } from "./art";
import { TryCall } from "./trycall";
import { useLoad, useText } from "./ui";
import { InteractiveLab } from "./demo-lab";

type LangLine = [en: string, kn: string];
export type Goal = "inherit" | "sell" | "borrow";
type SceneKind = "file" | "people" | "records" | "scan" | "compare" | "law" | "plan" | "sms" | "whatsapp" | "call" | "reply" | "statement" | "watch" | "review" | "office" | "outcome";
type Scene = { kind: SceneKind; title: LangLine; body: LangLine };
export type Story = {
  title: LangLine; subtitle: LangLine; number: string; people: LangLine; record: LangLine;
  mismatch: LangLine; callPrompt: LangLine; reply: LangLine; answer: LangLine; statement: LangLine; review: LangLine; office: LangLine;
  outcome: LangLine; outcomeTone: "warn" | "ok"; lawIds: string[];
};
type LawItem = { id: string; title: string; sections: string[]; sourceUrl: string; use: string; check: string };

const stories: Record<Goal, Story> = {
  inherit: {
    title: ["Inheritance", "ವಾರಸತ್ವ"], subtitle: ["A missing daughter must be heard", "ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲದ ಮಗಳನ್ನು ಕೇಳಬೇಕು"], number: "LIRA-DEMO-101",
    people: ["A father has died. H1, his daughter, asks to update the family record. Names and phone numbers are fictional.", "ತಂದೆ ನಿಧನರಾಗಿದ್ದಾರೆ. ಮಗಳು H1 ಕುಟುಂಬದ ದಾಖಲೆ ನವೀಕರಿಸಲು ಕೇಳುತ್ತಾರೆ. ಹೆಸರುಗಳು ಮತ್ತು ದೂರವಾಣಿ ಸಂಖ್ಯೆಗಳು ಕಲ್ಪಿತ."],
    record: ["The desk compares the reported family with a sample family-tree record and the current Record of Rights. The sample is not certified proof.", "ಡೆಸ್ಕ್ ಹೇಳಲಾದ ಕುಟುಂಬವನ್ನು ಮಾದರಿ ವಂಶವೃಕ್ಷ ದಾಖಲೆ ಮತ್ತು ಹಾಲಿ ಹಕ್ಕುಗಳ ದಾಖಲೆಯೊಂದಿಗೆ ಹೋಲಿಸುತ್ತದೆ. ಮಾದರಿ ಪ್ರಮಾಣಿತ ಸಾಕ್ಷ್ಯವಲ್ಲ."],
    mismatch: ["The first list contains only H1. That is a claim to check, not proof that no other heir exists.", "ಮೊದಲ ಪಟ್ಟಿಯಲ್ಲಿ H1 ಮಾತ್ರ ಇದ್ದಾರೆ. ಬೇರೆ ವಾರಸುದಾರರಿಲ್ಲ ಎಂಬುದಕ್ಕೆ ಇದು ಸಾಕ್ಷ್ಯವಲ್ಲ; ಪರಿಶೀಲಿಸಬೇಕಾದ ಹೇಳಿಕೆ."],
    callPrompt: ["This is a fictional LiRA call about a family record. Press 1 to report someone missing, 8 for a later call, or 0 to speak to a person.", "ಇದು ಕುಟುಂಬ ದಾಖಲೆಯ ಕಲ್ಪಿತ LiRA ಕರೆ. ಯಾರಾದರೂ ಬಿಟ್ಟಿದ್ದರೆ 1, ನಂತರದ ಕರೆಗೆ 8, ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ಮಾತನಾಡಲು 0 ಒತ್ತಿ."],
    reply: ["H1 presses 1 and says: “My sister also survives our father.” The read-back captures a possible H2; it does not create consent for H2.", "H1 1 ಒತ್ತಿ, ‘ನನ್ನ ಸಹೋದರಿಯೂ ತಂದೆಯ ನಂತರ ಬದುಕಿದ್ದಾರೆ’ ಎನ್ನುತ್ತಾರೆ. ಮರುಓದು ಸಾಧ್ಯ H2 ಅನ್ನು ದಾಖಲಿಸುತ್ತದೆ; H2 ಪರವಾಗಿ ಒಪ್ಪಿಗೆ ನೀಡುವುದಿಲ್ಲ."],
    answer: ["My sister also survives our father.", "ನನ್ನ ಸಹೋದರಿಯೂ ತಂದೆಯ ನಂತರ ಬದುಕಿದ್ದಾರೆ."],
    statement: ["The statement is versioned as H1's report. H2 must receive a private contact attempt and a chance to correct the list.", "ಹೇಳಿಕೆಯನ್ನು H1 ರ ವರದಿಯಾಗಿ ಆವೃತ್ತಿ ಮಾಡಲಾಗುತ್ತದೆ. H2 ಅನ್ನು ಖಾಸಗಿಯಾಗಿ ಸಂಪರ್ಕಿಸಿ ಪಟ್ಟಿಯನ್ನು ಸರಿಪಡಿಸುವ ಅವಕಾಶ ನೀಡಬೇಕು."],
    review: ["The reviewer checks identity evidence and the family-tree source independently. A completed call is not identity proof.", "ಪರಿಶೀಲಕರು ಗುರುತಿನ ಸಾಕ್ಷ್ಯ ಮತ್ತು ವಂಶವೃಕ್ಷ ಮೂಲವನ್ನು ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ಪೂರ್ಣಗೊಂಡ ಕರೆ ಗುರುತಿನ ಸಾಕ್ಷ್ಯವಲ್ಲ."],
    office: ["The revenue office is asked for a current certified entry and the mutation procedure. A revenue entry alone does not settle disputed title.", "ಕಂದಾಯ ಕಚೇರಿಯಿಂದ ಹಾಲಿ ಪ್ರಮಾಣಿತ ದಾಖಲೆ ಮತ್ತು ಬದಲಾವಣೆ ಕ್ರಮವನ್ನು ಕೇಳಲಾಗುತ್ತದೆ. ಕಂದಾಯ ದಾಖಲೆ ಮಾತ್ರ ವಿವಾದಿತ ಹಕ್ಕನ್ನು ತೀರ್ಮಾನಿಸುವುದಿಲ್ಲ."],
    outcome: ["The file stays incomplete until H2 is found and independently heard, and the supporting record is checked. The demo never marks silence as agreement.", "H2 ಅನ್ನು ಕಂಡು ಸ್ವತಂತ್ರವಾಗಿ ಕೇಳಿ, ಬೆಂಬಲ ದಾಖಲೆ ಪರಿಶೀಲಿಸುವವರೆಗೆ ಕಡತ ಅಪೂರ್ಣವಾಗಿರುತ್ತದೆ. ಮೌನವನ್ನು ಒಪ್ಪಿಗೆ ಎಂದು ಪರಿಗಣಿಸುವುದಿಲ್ಲ."],
    outcomeTone: "warn", lawIds: ["in-succession-applicability", "ka-records-mutation", "in-mutation-title-2023"],
  },
  sell: {
    title: ["Land sale", "ಜಮೀನು ಮಾರಾಟ"], subtitle: ["A co-owner raises an objection", "ಸಹ ಮಾಲೀಕರು ಆಕ್ಷೇಪಣೆ ಎತ್ತುತ್ತಾರೆ"], number: "LIRA-DEMO-202",
    people: ["H1 proposes a sale of a fictional agricultural parcel. H2 is recorded as a possible co-owner and must be contacted separately.", "H1 ಕಲ್ಪಿತ ಕೃಷಿ ಜಮೀನು ಮಾರಾಟಕ್ಕೆ ಮುಂದಾಗುತ್ತಾರೆ. H2 ಸಾಧ್ಯ ಸಹ ಮಾಲೀಕರಾಗಿ ದಾಖಲಾಗಿದ್ದು, ಅವರನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಸಂಪರ್ಕಿಸಬೇಕು."],
    record: ["The desk checks a sample Record of Rights, mutation history, survey extent and draft sale terms. No sample document proves ownership.", "ಡೆಸ್ಕ್ ಮಾದರಿ ಹಕ್ಕುಗಳ ದಾಖಲೆ, ಬದಲಾವಣೆ ಇತಿಹಾಸ, ಸರ್ವೆ ವಿಸ್ತೀರ್ಣ ಮತ್ತು ಕರಡು ಮಾರಾಟ ಷರತ್ತುಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತದೆ. ಮಾದರಿ ದಾಖಲೆ ಮಾಲೀಕತ್ವದ ಸಾಕ್ಷ್ಯವಲ್ಲ."],
    mismatch: ["The draft deed's extent differs from the survey entry. LiRA flags it for a source check before registration.", "ಕರಡು ಪತ್ರದ ವಿಸ್ತೀರ್ಣ ಸರ್ವೆ ದಾಖಲೆಯಿಂದ ಭಿನ್ನವಾಗಿದೆ. ನೋಂದಣಿಗೆ ಮೊದಲು ಮೂಲ ಪರಿಶೀಲನೆಗಾಗಿ LiRA ಗುರುತಿಸುತ್ತದೆ."],
    callPrompt: ["This is a fictional LiRA call about a proposed land sale. Press 1 to report agreement, 2 to object, 8 for a later call, or 0 to speak to a person.", "ಇದು ಪ್ರಸ್ತಾವಿತ ಜಮೀನು ಮಾರಾಟದ ಕಲ್ಪಿತ LiRA ಕರೆ. ಒಪ್ಪಿಗೆ ತಿಳಿಸಲು 1, ಆಕ್ಷೇಪಿಸಲು 2, ನಂತರದ ಕರೆಗೆ 8, ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ಮಾತನಾಡಲು 0 ಒತ್ತಿ."],
    reply: ["H2 answers the simulated call and presses 2: “I disagree with this sale.” The answer is read back and recorded as an objection.", "H2 ಕಲ್ಪಿತ ಕರೆಯಲ್ಲಿ ಉತ್ತರಿಸಿ 2 ಒತ್ತುತ್ತಾರೆ: ‘ಈ ಮಾರಾಟಕ್ಕೆ ನನ್ನ ಆಕ್ಷೇಪವಿದೆ.’ ಉತ್ತರವನ್ನು ಮರುಓದಿ ಆಕ್ಷೇಪಣೆಯಾಗಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ."],
    answer: ["I disagree with this sale.", "ಈ ಮಾರಾಟಕ್ಕೆ ನನ್ನ ಆಕ್ಷೇಪವಿದೆ."],
    statement: ["H2's objection is preserved as a separate statement. H1 cannot overwrite it or speak on H2's behalf.", "H2 ರ ಆಕ್ಷೇಪಣೆಯನ್ನು ಪ್ರತ್ಯೇಕ ಹೇಳಿಕೆಯಾಗಿ ಉಳಿಸಲಾಗುತ್ತದೆ. H1 ಅದನ್ನು ಬದಲಾಯಿಸಲಾರರು ಅಥವಾ H2 ಪರವಾಗಿ ಮಾತನಾಡಲಾರರು."],
    review: ["A reviewer checks the discrepancy and objection. The case is held for human resolution, rather than being routed as an agreed sale.", "ಪರಿಶೀಲಕರು ವ್ಯತ್ಯಾಸ ಮತ್ತು ಆಕ್ಷೇಪಣೆಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ಒಪ್ಪಿಗೆಯ ಮಾರಾಟವಾಗಿ ಮುಂದುವರಿಸದೆ ಮಾನವ ಪರಿಹಾರಕ್ಕಾಗಿ ಪ್ರಕರಣವನ್ನು ತಡೆಹಿಡಿಯಲಾಗುತ್ತದೆ."],
    office: ["The parties ask the survey and registration offices which corrected records and instrument are required. A local adviser checks restrictions and exceptions.", "ಯಾವ ಸರಿಪಡಿಸಿದ ದಾಖಲೆ ಮತ್ತು ಪತ್ರ ಬೇಕು ಎಂದು ಸರ್ವೆ ಹಾಗೂ ನೋಂದಣಿ ಕಚೇರಿಗಳನ್ನು ಕೇಳುತ್ತಾರೆ. ಸ್ಥಳೀಯ ಸಲಹೆಗಾರರು ನಿರ್ಬಂಧ ಮತ್ತು ವಿನಾಯಿತಿಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ."],
    outcome: ["The sale remains on hold. LiRA records the objection and next actions; it does not transfer land or issue a title certificate.", "ಮಾರಾಟ ತಡೆಹಿಡಿಯಲ್ಪಟ್ಟಿದೆ. LiRA ಆಕ್ಷೇಪಣೆ ಮತ್ತು ಮುಂದಿನ ಕ್ರಮವನ್ನು ದಾಖಲಿಸುತ್ತದೆ; ಜಮೀನು ವರ್ಗಾಯಿಸುವುದಿಲ್ಲ ಅಥವಾ ಹಕ್ಕು ಪ್ರಮಾಣಪತ್ರ ನೀಡುವುದಿಲ್ಲ."],
    outcomeTone: "warn", lawIds: ["in-sale-instrument", "in-registration", "ka-agricultural-transfer"],
  },
  borrow: {
    title: ["Land-backed borrowing", "ಜಮೀನು ಆಧಾರಿತ ಸಾಲ"], subtitle: ["A lender needs verified records", "ಸಾಲದಾತರಿಗೆ ಪರಿಶೀಲಿತ ದಾಖಲೆ ಬೇಕು"], number: "LIRA-DEMO-303",
    people: ["H1 asks about financing for a fictional farm. The desk records the purpose and the people whose interests could be affected.", "H1 ಕಲ್ಪಿತ ಜಮೀನಿಗೆ ಹಣಕಾಸು ಕುರಿತು ಕೇಳುತ್ತಾರೆ. ಡೆಸ್ಕ್ ಉದ್ದೇಶ ಮತ್ತು ಪರಿಣಾಮವಾಗಬಹುದಾದ ಹಿತಾಸಕ್ತಿಯವರನ್ನು ದಾಖಲಿಸುತ್ತದೆ."],
    record: ["A sample Record of Rights, land-use entry and encumbrance information are placed in a lender checklist. They are marked as sample data.", "ಮಾದರಿ ಹಕ್ಕುಗಳ ದಾಖಲೆ, ಭೂ ಬಳಕೆ ದಾಖಲೆ ಮತ್ತು ಹೊರೆ ಮಾಹಿತಿಯನ್ನು ಸಾಲದಾತರ ಪರಿಶೀಲನಾ ಪಟ್ಟಿಯಲ್ಲಿ ಇಡಲಾಗುತ್ತದೆ. ಅವು ಮಾದರಿ ದತ್ತಾಂಶವೆಂದು ಗುರುತಿಸಲಾಗುತ್ತದೆ."],
    mismatch: ["The parcel classification and proposed security do not yet match. LiRA withholds an automatic valuation and asks for a current source record.", "ಜಮೀನಿನ ವರ್ಗೀಕರಣ ಮತ್ತು ಪ್ರಸ್ತಾವಿತ ಭದ್ರತೆ ಇನ್ನೂ ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ. LiRA ಸ್ವಯಂಚಾಲಿತ ಮೌಲ್ಯಮಾಪನ ನೀಡದೆ ಹಾಲಿ ಮೂಲ ದಾಖಲೆ ಕೇಳುತ್ತದೆ."],
    callPrompt: ["This is a fictional LiRA call about a land-backed loan. Press 1 to request written terms, 8 for a later call, or 0 to speak to a person.", "ಇದು ಜಮೀನು ಆಧಾರಿತ ಸಾಲದ ಕಲ್ಪಿತ LiRA ಕರೆ. ಬರವಣಿಗೆಯ ಷರತ್ತು ಕೇಳಲು 1, ನಂತರದ ಕರೆಗೆ 8, ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ಮಾತನಾಡಲು 0 ಒತ್ತಿ."],
    reply: ["H1 confirms the loan purpose on the simulated call, then asks for the terms in writing. A call response is not a mortgage signature or lender approval.", "H1 ಕಲ್ಪಿತ ಕರೆಯಲ್ಲಿ ಸಾಲದ ಉದ್ದೇಶ ದೃಢಪಡಿಸಿ ಷರತ್ತುಗಳನ್ನು ಬರವಣಿಗೆಯಲ್ಲಿ ಕೇಳುತ್ತಾರೆ. ಕರೆ ಉತ್ತರವು ಅಡಮಾನ ಸಹಿ ಅಥವಾ ಸಾಲದಾತರ ಅನುಮೋದನೆ ಅಲ್ಲ."],
    answer: ["Please give me the loan terms in writing.", "ದಯವಿಟ್ಟು ಸಾಲದ ಷರತ್ತುಗಳನ್ನು ಬರವಣಿಗೆಯಲ್ಲಿ ನೀಡಿ."],
    statement: ["The request and the exact words read back are preserved. Any co-owner or guarantor question remains open until checked separately.", "ವಿನಂತಿ ಮತ್ತು ಮರುಓದಿದ ನಿಖರ ಪದಗಳನ್ನು ಉಳಿಸಲಾಗುತ್ತದೆ. ಸಹ ಮಾಲೀಕ ಅಥವಾ ಜಾಮೀನುದಾರರ ಪ್ರಶ್ನೆ ಪ್ರತ್ಯೇಕ ಪರಿಶೀಲನೆಯವರೆಗೆ ಬಾಕಿ ಇರುತ್ತದೆ."],
    review: ["A reviewer checks land classification, current records and the lender's own requirements. A qualified valuer, not LiRA, determines collateral value.", "ಪರಿಶೀಲಕರು ಭೂ ವರ್ಗೀಕರಣ, ಹಾಲಿ ದಾಖಲೆ ಮತ್ತು ಸಾಲದಾತರ ಅವಶ್ಯಕತೆಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ. LiRA ಅಲ್ಲ, ಅರ್ಹ ಮೌಲ್ಯಮಾಪಕರು ಅಡಮಾನ ಮೌಲ್ಯ ನಿರ್ಧರಿಸುತ್ತಾರೆ."],
    office: ["The lender receives a preparation checklist. An adviser checks the applicable mortgage form and agricultural-land rules before any instrument is signed.", "ಸಾಲದಾತರಿಗೆ ಸಿದ್ಧತಾ ಪಟ್ಟಿ ನೀಡಲಾಗುತ್ತದೆ. ಯಾವುದೇ ಪತ್ರಕ್ಕೆ ಸಹಿ ಮಾಡುವ ಮೊದಲು ಸಲಹೆಗಾರರು ಅನ್ವಯಿಸುವ ಅಡಮಾನ ರೂಪ ಮತ್ತು ಕೃಷಿ ಜಮೀನಿನ ನಿಯಮ ಪರಿಶೀಲಿಸುತ್ತಾರೆ."],
    outcome: ["The lender packet is ready for human review. No loan, mortgage, appraisal or legal approval is issued by this demo.", "ಸಾಲದಾತರ ಕಡತ ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಸಿದ್ಧವಾಗಿದೆ. ಈ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ಸಾಲ, ಅಡಮಾನ, ಮೌಲ್ಯಮಾಪನ ಅಥವಾ ಕಾನೂನು ಅನುಮೋದನೆ ನೀಡುವುದಿಲ್ಲ."],
    outcomeTone: "ok", lawIds: ["in-mortgage", "in-agricultural-security", "in-registration"],
  },
};

const line = (en: string, kn: string): LangLine => [en, kn];
function makeScenes(story: Story): Scene[] {
  return [
    { kind: "file", title: line("1. Open the case", "೧. ಪ್ರಕರಣ ಆರಂಭಿಸಿ"), body: story.people },
    { kind: "people", title: line("2. Identify everyone affected", "೨. ಪರಿಣಾಮವಾಗುವ ಎಲ್ಲರನ್ನು ಗುರುತಿಸಿ"), body: line("LiRA creates anonymous H-tokens for each reported person. The contact list is a task list, not a legal finding of who inherits or owns the land.", "LiRA ಪ್ರತಿ ಹೇಳಲಾದ ವ್ಯಕ್ತಿಗೆ ಅನಾಮಧೇಯ H ಗುರುತು ನೀಡುತ್ತದೆ. ಸಂಪರ್ಕ ಪಟ್ಟಿ ಒಂದು ಕಾರ್ಯ ಪಟ್ಟಿ; ಯಾರು ವಾರಸುದಾರರು ಅಥವಾ ಮಾಲೀಕರು ಎಂಬ ಕಾನೂನು ತೀರ್ಮಾನವಲ್ಲ.") },
    { kind: "records", title: line("3. Gather source records", "೩. ಮೂಲ ದಾಖಲೆಗಳನ್ನು ಸಂಗ್ರಹಿಸಿ"), body: story.record },
    { kind: "scan", title: line("4. Scan and extract fields", "೪. ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ವಿವರ ತೆಗೆಯಿರಿ"), body: line("The scan tool highlights names, dates, survey numbers and extents for a person to verify against the image. OCR output is never treated as certified evidence.", "ಸ್ಕ್ಯಾನ್ ಸಾಧನವು ಹೆಸರು, ದಿನಾಂಕ, ಸರ್ವೆ ಸಂಖ್ಯೆ ಮತ್ತು ವಿಸ್ತೀರ್ಣವನ್ನು ಚಿತ್ರಕ್ಕೆ ಹೋಲಿಸಿ ಪರಿಶೀಲಿಸಲು ತೋರಿಸುತ್ತದೆ. OCR ಫಲಿತಾಂಶವನ್ನು ಪ್ರಮಾಣಿತ ಸಾಕ್ಷ್ಯವೆಂದು ಪರಿಗಣಿಸುವುದಿಲ್ಲ.") },
    { kind: "compare", title: line("5. Compare and flag", "೫. ಹೋಲಿಸಿ ಗುರುತಿಸಿ"), body: story.mismatch },
    { kind: "law", title: line("6. Check the legal route", "೬. ಕಾನೂನು ಮಾರ್ಗ ಪರಿಶೀಲಿಸಿ"), body: line("LiRA shows selected published references and the questions to put to the local office or adviser. Applicability depends on the people, parcel, date and current amendments.", "LiRA ಆಯ್ದ ಪ್ರಕಟಿತ ಕಾನೂನು ಉಲ್ಲೇಖಗಳು ಮತ್ತು ಸ್ಥಳೀಯ ಕಚೇರಿ ಅಥವಾ ಸಲಹೆಗಾರರಿಗೆ ಕೇಳಬೇಕಾದ ಪ್ರಶ್ನೆಗಳನ್ನು ತೋರಿಸುತ್ತದೆ. ಅನ್ವಯವು ವ್ಯಕ್ತಿ, ಜಮೀನು, ದಿನಾಂಕ ಮತ್ತು ಹಾಲಿ ತಿದ್ದುಪಡಿಗಳ ಮೇಲೆ ಅವಲಂಬಿತವಾಗಿದೆ.") },
    { kind: "plan", title: line("7. Plan private outreach", "೭. ಖಾಸಗಿ ಸಂಪರ್ಕ ಯೋಜಿಸಿ"), body: line("Each affected person gets their own contact attempt. Protected or unreachable people are marked for a safer follow-up; silence never counts as consent.", "ಪರಿಣಾಮವಾಗುವ ಪ್ರತಿಯೊಬ್ಬರನ್ನೂ ಪ್ರತ್ಯೇಕವಾಗಿ ಸಂಪರ್ಕಿಸಲು ಯೋಜಿಸಲಾಗುತ್ತದೆ. ರಕ್ಷಿತ ಅಥವಾ ತಲುಪದ ವ್ಯಕ್ತಿಗಳಿಗೆ ಸುರಕ್ಷಿತ ಮುಂದಿನ ಕ್ರಮ; ಮೌನವನ್ನು ಒಪ್ಪಿಗೆ ಎಂದು ಪರಿಗಣಿಸುವುದಿಲ್ಲ.") },
    { kind: "sms", title: line("8. Heads-up SMS", "೮. ಮುನ್ಸೂಚನೆ SMS"), body: line("A short notice asks the person to check the case through a trusted desk. In this public walkthrough the message is only a preview; it is not sent.", "ನಂಬಲರ್ಹ ಡೆಸ್ಕ್ ಮೂಲಕ ಪ್ರಕರಣ ಪರಿಶೀಲಿಸಲು ಕಿರು ಸೂಚನೆ ಕೇಳುತ್ತದೆ. ಈ ಸಾರ್ವಜನಿಕ ಪ್ರಾತ್ಯಕ್ಷಿಕೆಯಲ್ಲಿ ಸಂದೇಶ ಕೇವಲ ಮುನ್ನೋಟ; ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ.") },
    { kind: "whatsapp", title: line("9. WhatsApp notice", "೯. WhatsApp ಸೂಚನೆ"), body: line("The same safety message is shown as a WhatsApp preview. A real sandbox message requires the recipient to join and an approved trial template.", "ಅದೇ ಸುರಕ್ಷತಾ ಸಂದೇಶವನ್ನು WhatsApp ಮುನ್ನೋಟವಾಗಿ ತೋರಿಸಲಾಗುತ್ತದೆ. ನಿಜವಾದ ಸ್ಯಾಂಡ್‌ಬಾಕ್ಸ್ ಸಂದೇಶಕ್ಕೆ ಸ್ವೀಕರಿಸುವವರು ಸೇರಬೇಕು ಮತ್ತು ಅನುಮೋದಿತ ಟ್ರಯಲ್ ಮಾದರಿ ಬೇಕು.") },
    { kind: "call", title: line("10. Automated call", "೧೦. ಸ್ವಯಂಚಾಲಿತ ಕರೆ"), body: line("The demo rings a fictional participant on screen, explains the purpose and offers a later or human option. No external phone is called.", "ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ಪರದೆಯಲ್ಲಿ ಕಲ್ಪಿತ ವ್ಯಕ್ತಿಗೆ ಕರೆ ತೋರಿಸಿ ಉದ್ದೇಶ ವಿವರಿಸುತ್ತದೆ; ನಂತರ ಅಥವಾ ಮಾನವ ಸಂಪರ್ಕದ ಆಯ್ಕೆ ನೀಡುತ್ತದೆ. ಹೊರಗಿನ ದೂರವಾಣಿಗೆ ಕರೆ ಹೋಗುವುದಿಲ್ಲ.") },
    { kind: "reply", title: line("11. Hear the response", "೧೧. ಉತ್ತರವನ್ನು ಕೇಳಿ"), body: story.reply },
    { kind: "statement", title: line("12. Preserve the statement", "೧೨. ಹೇಳಿಕೆಯನ್ನು ಉಳಿಸಿ"), body: story.statement },
    { kind: "watch", title: line("13. Watch and alert", "೧೩. ಗಮನಿಸಿ ಮತ್ತು ಎಚ್ಚರಿಸಿ"), body: line("The file tracks who was reached, who was not, objections and official dates. An alert is queued for human review; this preview sends nothing.", "ಯಾರನ್ನು ತಲುಪಿದೆ, ಯಾರನ್ನು ತಲುಪಿಲ್ಲ, ಆಕ್ಷೇಪಣೆಗಳು ಮತ್ತು ಅಧಿಕೃತ ದಿನಾಂಕಗಳನ್ನು ಕಡತ ಗಮನಿಸುತ್ತದೆ. ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಎಚ್ಚರಿಕೆ ಇಡಲಾಗುತ್ತದೆ; ಈ ಮುನ್ನೋಟ ಏನನ್ನೂ ಕಳುಹಿಸುವುದಿಲ್ಲ.") },
    { kind: "review", title: line("14. Independent review", "೧೪. ಸ್ವತಂತ್ರ ಪರಿಶೀಲನೆ"), body: story.review },
    { kind: "office", title: line("15. Prepare the next office step", "೧೫. ಮುಂದಿನ ಕಚೇರಿ ಕ್ರಮ ಸಿದ್ಧಪಡಿಸಿ"), body: story.office },
    { kind: "outcome", title: line("16. Record the outcome", "೧೬. ಫಲಿತಾಂಶ ದಾಖಲಿಸಿ"), body: story.outcome },
  ];
}

function Visual({ kind, story, language }: { kind: SceneKind; story: Story; language: "en" | "kn" }) {
  const pick = (value: LangLine) => value[language === "en" ? 0 : 1];
  if (kind === "sms" || kind === "whatsapp") return <div className="demo-message">
    <div className="demo-message-top"><strong>{kind === "sms" ? "SMS" : "WhatsApp"}</strong><span>{language === "en" ? "SIMULATED · NOT SENT" : "ಕಲ್ಪಿತ · ಕಳುಹಿಸಿಲ್ಲ"}</span></div>
    <p>{language === "en" ? `LiRA demo ${story.number}: A land record question needs your private review. No payment, OTP or Aadhaar is requested. Ask the listed desk for help.`
      : `LiRA ಮಾದರಿ ${story.number}: ಜಮೀನು ದಾಖಲೆ ಪ್ರಶ್ನೆಯನ್ನು ಖಾಸಗಿಯಾಗಿ ಪರಿಶೀಲಿಸಿ. ಹಣ, OTP ಅಥವಾ ಆಧಾರ್ ಕೇಳುವುದಿಲ್ಲ. ಸಹಾಯಕ್ಕೆ ಸೂಚಿಸಿದ ಡೆಸ್ಕ್ ಸಂಪರ್ಕಿಸಿ.`}</p>
    <small>{language === "en" ? "Illustration only. Trial messaging uses Twilio-provided templates." : "ಚಿತ್ರಣ ಮಾತ್ರ. ಟ್ರಯಲ್ ಸಂದೇಶಕ್ಕೆ Twilio ಅನುಮೋದಿತ ಮಾದರಿ ಬೇಕು."}</small>
  </div>;
  if (kind === "call" || kind === "reply") return <div className="demo-phone">
    <div className="demo-phone-top"><span className="demo-call-dot" /><strong>{language === "en" ? "SIMULATED VOICE CALL" : "ಕಲ್ಪಿತ ಧ್ವನಿ ಕರೆ"}</strong><span>H1</span></div>
    <p className="demo-quote">“{pick(kind === "call" ? story.callPrompt : story.answer)}”</p>
    <div className="demo-keys"><span>1</span><span>2</span><span>8</span><span>0</span></div>
    <small>{language === "en" ? "No phone number is collected and no real call is placed." : "ದೂರವಾಣಿ ಸಂಖ್ಯೆ ಪಡೆಯುವುದಿಲ್ಲ; ನಿಜವಾದ ಕರೆ ಮಾಡುವುದಿಲ್ಲ."}</small>
  </div>;
  if (kind === "outcome") return <div className="demo-outcome"><span className={"demo-outcome-mark " + story.outcomeTone}>{story.outcomeTone === "ok" ? "✓" : "!"}</span><strong>{pick(story.outcome)}</strong><small>{language === "en" ? "Fictional walkthrough · no case or legal outcome was recorded" : "ಕಲ್ಪಿತ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ · ಪ್ರಕರಣ ಅಥವಾ ಕಾನೂನು ಫಲಿತಾಂಶ ದಾಖಲಾಗಿಲ್ಲ"}</small></div>;
  return <div className="demo-record">
    <div className="demo-record-line"><span>{language === "en" ? "CASE" : "ಪ್ರಕರಣ"}</span><strong>{story.number}</strong></div>
    <div className="demo-record-line"><span>{language === "en" ? "PATH" : "ಮಾರ್ಗ"}</span><strong>{pick(story.title)}</strong></div>
    <div className="demo-record-line"><span>{language === "en" ? "EVIDENCE" : "ಸಾಕ್ಷ್ಯ"}</span><strong>{kind === "law" ? (language === "en" ? "Published references" : "ಪ್ರಕಟಿತ ಉಲ್ಲೇಖಗಳು") : kind === "review" ? (language === "en" ? "Human check required" : "ಮಾನವ ಪರಿಶೀಲನೆ ಅಗತ್ಯ") : (language === "en" ? "Sample records only" : "ಮಾದರಿ ದಾಖಲೆಗಳು ಮಾತ್ರ")}</strong></div>
    <div className="demo-record-line"><span>{language === "en" ? "STATUS" : "ಸ್ಥಿತಿ"}</span><strong>{language === "en" ? "Illustrative, not filed" : "ಚಿತ್ರಣ ಮಾತ್ರ, ಸಲ್ಲಿಸಿಲ್ಲ"}</strong></div>
  </div>;
}

export function DemoPage({ scenario, language }: { scenario?: string; language: ReactNode }) {
  const { lang } = useText();
  const [mode, setMode] = useState<"try" | "watch">("try");
  const fullTour = !scenario || scenario === "all";
  const [tourGoal, setTourGoal] = useState<Goal>("inherit");
  const goal: Goal = fullTour ? tourGoal : scenario === "sell" || scenario === "borrow" ? scenario : "inherit";
  const story = stories[goal];
  const scenes = useMemo(() => makeScenes(story), [story]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [fast, setFast] = useState(false);
  const [tryCall, setTryCall] = useState(false);
  const pick = (value: LangLine) => value[lang === "en" ? 0 : 1];
  const law = useLoad<{ items: LawItem[] }>("/v1/public/land-law/KA?goal=" + goal);
  const references = (law.data?.items ?? []).filter(item => story.lawIds.includes(item.id));
  useEffect(() => { if (fullTour) setTourGoal("inherit"); }, [fullTour]);
  useEffect(() => { setAt(0); setPlaying(true); }, [goal]);
  useEffect(() => {
    if (mode !== "watch" || !playing || (at === scenes.length - 1 && (!fullTour || goal === "borrow"))) return;
    const timer = window.setTimeout(() => {
      if (at === scenes.length - 1) setTourGoal(goal === "inherit" ? "sell" : "borrow");
      else setAt(value => value + 1);
    }, fast ? 1700 : 3400);
    return () => clearTimeout(timer);
  }, [at, fast, playing, scenes.length, fullTour, goal, mode]);
  const scene = scenes[at]!;
  const setStep = (value: number) => { setAt(value); setPlaying(value < scenes.length - 1); };
  return <div className="demo-page">
    <header className="demo-top"><Brand /><nav aria-label={lang === "en" ? "Demo navigation" : "ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ನ್ಯಾವಿಗೇಶನ್"}>
      <a href="#/">{lang === "en" ? "Home" : "ಮುಖಪುಟ"}</a><a href="#/public/law">{lang === "en" ? "Law library" : "ಕಾನೂನು ಗ್ರಂಥಾಲಯ"}</a>{language}</nav></header>
    <main className="demo-main" id="content">
      <div className="demo-intro"><span className="demo-eyebrow">{lang === "en" ? "PUBLIC • SELF-GUIDED" : "ಸಾರ್ವಜನಿಕ • ಸ್ವಯಂ ಮಾರ್ಗದರ್ಶನ"}</span>
        <h1>{lang === "en" ? "Experience LiRA, step by step" : "LiRA ಅನ್ನು ಹಂತ ಹಂತವಾಗಿ ಅನುಭವಿಸಿ"}</h1>
        <p>{lang === "en" ? "Work through three fictional cases yourself: inspect records, choose who to contact, handle a simulated call and decide what a reviewer should do. Prefer to watch? The automatic tour explains every step." : "ಮೂರು ಕಲ್ಪಿತ ಪ್ರಕರಣಗಳನ್ನು ನೀವೇ ನಿರ್ವಹಿಸಿ: ದಾಖಲೆ ಪರಿಶೀಲಿಸಿ, ಯಾರನ್ನು ಸಂಪರ್ಕಿಸಬೇಕು ಆಯ್ಕೆಮಾಡಿ, ಕಲ್ಪಿತ ಕರೆ ನಿರ್ವಹಿಸಿ ಮತ್ತು ಪರಿಶೀಲಕರ ಕ್ರಮ ನಿರ್ಧರಿಸಿ. ನೋಡಲು ಬಯಸಿದರೆ ಸ್ವಯಂಚಾಲಿತ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ಪ್ರತಿ ಹಂತ ವಿವರಿಸುತ್ತದೆ."}</p>
        <p className="demo-disclosure">{lang === "en" ? "Simulation only: no account, phone number, real call, SMS, WhatsApp message, case change or legal decision." : "ಕಲ್ಪಿತ ಮಾತ್ರ: ಖಾತೆ, ದೂರವಾಣಿ ಸಂಖ್ಯೆ, ನಿಜವಾದ ಕರೆ, SMS, WhatsApp ಸಂದೇಶ, ಪ್ರಕರಣ ಬದಲಾವಣೆ ಅಥವಾ ಕಾನೂನು ತೀರ್ಮಾನ ಇಲ್ಲ."}</p>
      </div>
      <div className="demo-scenarios" role="navigation" aria-label={lang === "en" ? "Choose a case" : "ಪ್ರಕರಣ ಆಯ್ಕೆಮಾಡಿ"}>{(Object.keys(stories) as Goal[]).map(key => <a key={key} href={"#/demo/" + key} aria-current={goal === key ? "page" : undefined}>
        <span>{stories[key].number}</span><strong>{pick(stories[key].title)}</strong><small>{pick(stories[key].subtitle)}</small></a>)}</div>
      <div className="demo-mode" role="group" aria-label={lang === "en" ? "Demo mode" : "ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ವಿಧಾನ"}><button type="button" aria-pressed={mode === "try"} onClick={() => setMode("try")}>{lang === "en" ? "Try the case yourself" : "ಪ್ರಕರಣವನ್ನು ನೀವೇ ಪ್ರಯತ್ನಿಸಿ"}</button><button type="button" aria-pressed={mode === "watch"} onClick={() => { setMode("watch"); setPlaying(true); }}>{lang === "en" ? "Watch automatically" : "ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನೋಡಿ"}</button><span>{lang === "en" ? "No sign-in or real messages" : "ಸೈನ್ ಇನ್ ಅಥವಾ ನಿಜವಾದ ಸಂದೇಶಗಳಿಲ್ಲ"}</span></div>
      {mode === "try" ? <InteractiveLab key={goal} goal={goal} story={story} lang={lang} nextCase={fullTour && goal !== "borrow" ? () => { setTourGoal(goal === "inherit" ? "sell" : "borrow"); document.querySelector(".demo-mode")?.scrollIntoView({ behavior: "smooth", block: "start" }); } : undefined} /> : <section className="demo-workspace" aria-label={lang === "en" ? "Automated walkthrough" : "ಸ್ವಯಂಚಾಲಿತ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ"}>
        <div className="demo-walkthrough">
          <div className="demo-controls"><div><span className="demo-eyebrow">{story.number}</span><h2>{pick(story.title)}</h2></div>
            <div className="demo-control-buttons"><button type="button" onClick={() => { if (at === scenes.length - 1) setStep(0); else setPlaying(value => !value); }}>{at === scenes.length - 1 ? (lang === "en" ? "Replay" : "ಮತ್ತೆ ನೋಡಿ") : playing ? (lang === "en" ? "Pause" : "ನಿಲ್ಲಿಸಿ") : (lang === "en" ? "Play" : "ಚಲಾಯಿಸಿ")}</button>
              <button type="button" aria-pressed={fast} onClick={() => setFast(value => !value)}>{fast ? "2×" : "1×"}</button></div></div>
          <div className="demo-progress" role="progressbar" aria-valuemin={1} aria-valuemax={scenes.length} aria-valuenow={at + 1} aria-label={lang === "en" ? "Demo progress" : "ಪ್ರಾತ್ಯಕ್ಷಿಕೆ ಪ್ರಗತಿ"}><i style={{ width: (at + 1) / scenes.length * 100 + "%" }} /></div>
          <div className="demo-step-count">{lang === "en" ? `Step ${at + 1} of ${scenes.length}${fullTour ? ` · Case ${goal === "inherit" ? 1 : goal === "sell" ? 2 : 3} of 3` : ""}` : `ಹಂತ ${at + 1} / ${scenes.length}${fullTour ? ` · ಪ್ರಕರಣ ${goal === "inherit" ? 1 : goal === "sell" ? 2 : 3} / 3` : ""}`}<span>{playing && !(at === scenes.length - 1 && (!fullTour || goal === "borrow")) ? (lang === "en" ? "Playing automatically" : "ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನಡೆಯುತ್ತಿದೆ") : (lang === "en" ? "Paused" : "ನಿಲ್ಲಿಸಲಾಗಿದೆ")}</span></div>
          <div className="demo-scene" aria-live="polite"><h3>{pick(scene.title)}</h3><p>{pick(scene.body)}</p><Visual kind={scene.kind} story={story} language={lang} /></div>
          <div className="demo-step-actions"><button type="button" disabled={at === 0} onClick={() => setStep(at - 1)}>{lang === "en" ? "← Previous" : "← ಹಿಂದಿನದು"}</button>
            <button type="button" disabled={at === scenes.length - 1} onClick={() => setStep(at + 1)}>{lang === "en" ? "Next →" : "ಮುಂದೆ →"}</button></div>
        </div>
        <aside className="demo-aside"><h2>{lang === "en" ? "What happens next" : "ಮುಂದೆ ಏನಾಗುತ್ತದೆ"}</h2><ol>{scenes.map((item, index) => <li key={item.kind}>
          <button type="button" aria-current={index === at ? "step" : undefined} onClick={() => setStep(index)}><span>{String(index + 1).padStart(2, "0")}</span>{pick(item.title).replace(/^\d+\.\s*/, "").replace(/^[೦-೯]+\.\s*/, "")}</button>
        </li>)}</ol></aside>
      </section>}
      <section className="demo-law"><div className="demo-law-head"><div><span className="demo-eyebrow">{lang === "en" ? "SOURCE NOTES" : "ಮೂಲ ಟಿಪ್ಪಣಿಗಳು"}</span><h2>{lang === "en" ? "The law behind this case" : "ಈ ಪ್ರಕರಣದ ಹಿಂದಿನ ಕಾನೂನು"}</h2></div><a href="#/public/law">{lang === "en" ? "Browse all references →" : "ಎಲ್ಲ ಉಲ್ಲೇಖಗಳನ್ನು ನೋಡಿ →"}</a></div>
        <p>{lang === "en" ? "Selected published references for Karnataka. These explain what to check; they do not decide the fictional case. Confirm the applicable law and current amendments with a qualified local adviser." : "ಕರ್ನಾಟಕಕ್ಕೆ ಆಯ್ದ ಪ್ರಕಟಿತ ಉಲ್ಲೇಖಗಳು. ಇವು ಏನು ಪರಿಶೀಲಿಸಬೇಕು ಎಂಬುದನ್ನು ವಿವರಿಸುತ್ತವೆ; ಕಲ್ಪಿತ ಪ್ರಕರಣವನ್ನು ತೀರ್ಮಾನಿಸುವುದಿಲ್ಲ. ಅನ್ವಯಿಸುವ ಕಾನೂನು ಮತ್ತು ಹಾಲಿ ತಿದ್ದುಪಡಿಗಳನ್ನು ಅರ್ಹ ಸ್ಥಳೀಯ ಸಲಹೆಗಾರರಿಂದ ದೃಢಪಡಿಸಿ."}</p>
        {law.loading && <p role="status">{lang === "en" ? "Loading sources…" : "ಮೂಲಗಳನ್ನು ತರಲಾಗುತ್ತಿದೆ…"}</p>}
        {law.error && <p role="alert">{lang === "en" ? "Sources are temporarily unavailable. Use the law library link above." : "ಮೂಲಗಳು ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ಮೇಲಿನ ಕಾನೂನು ಗ್ರಂಥಾಲಯದ ಲಿಂಕ್ ಬಳಸಿ."}</p>}
        <div className="demo-law-grid">{references.map(item => <article key={item.id}><small>{item.sections.join(", ")}</small><h3>{item.title}</h3><p>{item.use}</p><p className="demo-check"><strong>{lang === "en" ? "Check:" : "ಪರಿಶೀಲಿಸಿ:"}</strong> {item.check}</p><a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{lang === "en" ? "Official source ↗" : "ಅಧಿಕೃತ ಮೂಲ ↗"}</a></article>)}</div>
      </section>
      {mode === "watch" && goal === "inherit" && <section className="demo-further"><div><h2>{lang === "en" ? "Want to hear the call?" : "ಕರೆಯನ್ನು ಕೇಳಬೇಕೇ?"}</h2><p>{lang === "en" ? "Open the browser-based inheritance call simulation and press the same keys an heir can press. It uses the LiRA call script and saves nothing." : "ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕಲ್ಪಿತ ವಾರಸತ್ವ ಕರೆ ತೆರೆದು ವಾರಸುದಾರರು ಒತ್ತಬಹುದಾದ ಗುಂಡಿಗಳನ್ನು ಒತ್ತಿ. ಇದು LiRA ಕರೆ ಪಠ್ಯವನ್ನು ಬಳಸುತ್ತದೆ; ಏನನ್ನೂ ಉಳಿಸುವುದಿಲ್ಲ."}</p></div><button type="button" onClick={() => setTryCall(true)}><Icon name="phone" />{lang === "en" ? "Try the simulated call" : "ಕಲ್ಪಿತ ಕರೆ ಪ್ರಯತ್ನಿಸಿ"}</button></section>}
    </main>
    <footer className="demo-footer">LiRA · {lang === "en" ? "Fictional demonstration, not a title certificate or legal advice." : "ಕಲ್ಪಿತ ಪ್ರಾತ್ಯಕ್ಷಿಕೆ; ಹಕ್ಕು ಪ್ರಮಾಣಪತ್ರ ಅಥವಾ ಕಾನೂನು ಸಲಹೆಯಲ್ಲ."}</footer>
    {tryCall && <TryCall close={() => setTryCall(false)} />}
  </div>;
}
