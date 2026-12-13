/**
 * Real reports collected by web search on 13 December 2026, in our own words, with no personal names.
 * Each link was opened on 13 December 2026. Read the source before quoting a case. They are evidence that these things happen, not proof that anyone has tried LiRA.
 */
export type Verdict = "CATCHES" | "PREPARES" | "WARNS" | "CANNOT";
interface Kind { en: string; kn: string; verdict: Verdict; doesEn: string; doesKn: string; /** The automated test behind a CATCHES claim. */ proof?: string }

export const situations = {
  HEIR_LEFT_OUT: { en: "An heir is left out of the family list", kn: "ವಾರಸುದಾರರನ್ನು ಕುಟುಂಬ ಪಟ್ಟಿಯಿಂದ ಬಿಡಲಾಗುತ್ತದೆ", verdict: "CATCHES", proof: "a left-out daughter who subscribes",
    doesEn: "The left-out person can watch the land, another heir can say someone is missing, or a record can name them. Any of these holds the file.", doesKn: "ಬಿಟ್ಟುಹೋದವರು ಜಮೀನು ಗಮನಿಸಬಹುದು, ಇನ್ನೊಬ್ಬರು ಕಾಣೆಯಾಗಿದ್ದಾರೆ ಎನ್ನಬಹುದು, ಅಥವಾ ದಾಖಲೆಯಲ್ಲಿ ಹೆಸರಿರಬಹುದು. ಕಡತ ತಡೆಯುತ್ತದೆ." },
  FALSE_DEATH: { en: "A living person is shown as dead", kn: "ಬದುಕಿರುವವರನ್ನು ಮೃತರೆಂದು ತೋರಿಸಲಾಗುತ್ತದೆ", verdict: "CATCHES", proof: "cannot declare a living heir dead",
    doesEn: "One person cannot record a death, and someone who has answered the desk cannot simply be marked dead.", doesKn: "ಒಬ್ಬರೇ ಮರಣ ದಾಖಲಿಸಲಾಗದು; ಉತ್ತರಿಸಿದವರನ್ನು ಮೃತರೆನ್ನಲಾಗದು." },
  DENIED_SHARE: { en: "A woman or a sibling is pressed to give up or keep quiet", kn: "ಮಹಿಳೆ ಅಥವಾ ಸಹೋದರರ ಮೇಲೆ ಪಾಲು ಬಿಡಲು ಒತ್ತಡ", verdict: "CATCHES", proof: "opting an objecting sister",
    doesEn: "Each heir is asked alone. An objection blocks every figure and cannot be removed by the desk.", doesKn: "ಪ್ರತಿ ವಾರಸುದಾರರನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಕೇಳಲಾಗುತ್ತದೆ. ಆಕ್ಷೇಪ ಎಲ್ಲಾ ಮೊತ್ತ ತಡೆಯುತ್ತದೆ." },
  MINOR_SHARE: { en: "A child's share is sold without a court order", kn: "ನ್ಯಾಯಾಲಯ ಆದೇಶವಿಲ್ಲದೆ ಮಗುವಿನ ಪಾಲು ಮಾರಾಟ", verdict: "CATCHES", proof: "a minor's share stays blocked",
    doesEn: "All figures stay blocked until a central reviewer records the court order.", doesKn: "ಕೇಂದ್ರ ಪರಿಶೀಲಕರು ಆದೇಶ ದಾಖಲಿಸುವವರೆಗೆ ಎಲ್ಲಾ ಮೊತ್ತ ತಡೆ." },
  GRANTED_LAND: { en: "Government-granted land is sold against the law", kn: "ಸರ್ಕಾರ ಮಂಜೂರು ಮಾಡಿದ ಜಮೀನು ಕಾನೂನು ವಿರುದ್ಧ ಮಾರಾಟ", verdict: "CATCHES", proof: "granted land or a court stay",
    doesEn: "If the record shows a grant, figures are blocked until permission is recorded.", doesKn: "ದಾಖಲೆಯಲ್ಲಿ ಮಂಜೂರಿ ಇದ್ದರೆ ಅನುಮತಿ ದಾಖಲಿಸುವವರೆಗೆ ತಡೆ." },
  GOVT_LAND: { en: "Government land is passed off as private", kn: "ಸರ್ಕಾರಿ ಜಮೀನನ್ನು ಖಾಸಗಿ ಎಂದು ತೋರಿಸಲಾಗುತ್ತದೆ", verdict: "CATCHES", proof: "government land blocks every figure",
    doesEn: "Gomala, Bagair Hukum or inam land recorded by staff blocks every figure.", doesKn: "ಗೋಮಾಳ, ಬಗರ್ ಹುಕುಂ ಅಥವಾ ಇನಾಂ ಎಂದು ದಾಖಲಾದರೆ ಎಲ್ಲಾ ಮೊತ್ತ ತಡೆ." },
  COURT_CASE: { en: "A court case is missing from the land record", kn: "ನ್ಯಾಯಾಲಯ ಪ್ರಕರಣ ಭೂ ದಾಖಲೆಯಲ್ಲಿ ಕಾಣುವುದಿಲ್ಲ", verdict: "CATCHES", proof: "granted land or a court stay",
    doesEn: "A court search is on the checklist, and a recorded case or stay blocks every figure.", doesKn: "ನ್ಯಾಯಾಲಯ ಹುಡುಕಾಟ ಪಟ್ಟಿಯಲ್ಲಿದೆ; ಪ್ರಕರಣ ದಾಖಲಾದರೆ ಎಲ್ಲಾ ಮೊತ್ತ ತಡೆ." },
  BOUNDARY: { en: "A boundary or access fight", kn: "ಗಡಿ ಅಥವಾ ದಾರಿ ಜಗಳ", verdict: "CATCHES", proof: "a boundary dispute blocks",
    doesEn: "A recorded dispute blocks price figures and sends the family to the survey office.", doesKn: "ದಾಖಲಾದ ವಿವಾದ ಮೊತ್ತ ತಡೆದು ಸರ್ವೆ ಕಚೇರಿಗೆ ಕಳುಹಿಸುತ್ತದೆ." },
  ABSENT_HEIR: { en: "An heir who left is forgotten", kn: "ಊರು ಬಿಟ್ಟ ವಾರಸುದಾರರನ್ನು ಮರೆಯಲಾಗುತ್ತದೆ", verdict: "CATCHES", proof: "never answered keeps the file incomplete",
    doesEn: "The file stays incomplete until every listed heir has been reached.", doesKn: "ಪ್ರತಿ ವಾರಸುದಾರರನ್ನು ತಲುಪುವವರೆಗೆ ಕಡತ ಅಪೂರ್ಣ." },
  SECOND_FAMILY: { en: "Children of a second marriage are ignored", kn: "ಎರಡನೇ ಮದುವೆಯ ಮಕ್ಕಳನ್ನು ಕಡೆಗಣಿಸಲಾಗುತ್ತದೆ", verdict: "CATCHES", proof: "a daughter and a second wife",
    doesEn: "Every child and spouse is put on the contact list; an advocate decides shares.", doesKn: "ಎಲ್ಲಾ ಮಕ್ಕಳು ಮತ್ತು ಸಂಗಾತಿಗಳು ಸಂಪರ್ಕ ಪಟ್ಟಿಯಲ್ಲಿ; ಪಾಲು ವಕೀಲರು ನಿರ್ಧರಿಸುತ್ತಾರೆ." },
  DEAD_NAME: { en: "The record still shows a dead person", kn: "ದಾಖಲೆಯಲ್ಲಿ ಇನ್ನೂ ಮೃತರ ಹೆಸರು", verdict: "PREPARES",
    doesEn: "It prepares the family list, the papers and the office steps. The office makes the change.", doesKn: "ಕುಟುಂಬ ಪಟ್ಟಿ, ದಾಖಲೆ, ಕಚೇರಿ ಹಂತ ಸಿದ್ಧಪಡಿಸುತ್ತದೆ. ಬದಲಾವಣೆ ಕಚೇರಿ ಮಾಡುತ್ತದೆ." },
  IMPERSONATION: { en: "Someone pretends to be the owner or heir", kn: "ಮಾಲೀಕ ಅಥವಾ ವಾರಸುದಾರರಂತೆ ನಟನೆ", verdict: "WARNS",
    doesEn: "A shared phone number is raised and identity needs a second person, but a good impostor can pass.", doesKn: "ಒಂದೇ ಫೋನ್ ಸಂಖ್ಯೆ ಎಚ್ಚರಿಸುತ್ತದೆ; ಆದರೆ ಚತುರ ನಟ ತಪ್ಪಿಸಿಕೊಳ್ಳಬಹುದು." },
  FORGED_RECORD: { en: "A forged record, tree or deed", kn: "ನಕಲಿ ದಾಖಲೆ, ವಂಶವೃಕ್ಷ ಅಥವಾ ಪತ್ರ", verdict: "WARNS",
    doesEn: "Staff are sent to the official page to compare. Once suspected, every figure is blocked.", doesKn: "ಅಧಿಕೃತ ಪುಟದಲ್ಲಿ ಹೋಲಿಸಲು ಸೂಚಿಸುತ್ತದೆ. ಅನುಮಾನ ದಾಖಲಾದರೆ ಎಲ್ಲಾ ಮೊತ್ತ ತಡೆ." },
  LOAN_TRAP: { en: "A lender takes the land through a sale deed", kn: "ಸಾಲಗಾರರು ಕ್ರಯಪತ್ರದ ಮೂಲಕ ಜಮೀನು ಕಸಿಯುತ್ತಾರೆ", verdict: "WARNS",
    doesEn: "It tells families never to sign a sale deed as security and points to the collateral-free crop loan.", doesKn: "ಭದ್ರತೆಗೆ ಕ್ರಯಪತ್ರ ಸಹಿ ಮಾಡಬೇಡಿ ಎಂದು ಹೇಳಿ ಅಡಮಾನವಿಲ್ಲದ ಬೆಳೆ ಸಾಲ ತೋರಿಸುತ್ತದೆ." },
  HIDDEN_LOAN: { en: "A loan does not show on the record", kn: "ಸಾಲ ದಾಖಲೆಯಲ್ಲಿ ಕಾಣುವುದಿಲ್ಲ", verdict: "WARNS",
    doesEn: "It asks for the encumbrance certificate and CERSAI search, and says a blank column proves nothing.", doesKn: "ಋಣಭಾರ ಪತ್ರ ಮತ್ತು CERSAI ಹುಡುಕಾಟ ಕೇಳುತ್ತದೆ; ಖಾಲಿ ಕಾಲಂ ಸಾಕ್ಷಿಯಲ್ಲ." },
  BRIBE: { en: "Money is demanded to change the record", kn: "ದಾಖಲೆ ಬದಲಿಸಲು ಲಂಚ ಕೇಳುತ್ತಾರೆ", verdict: "WARNS",
    doesEn: "It reads the record free, lists the papers and steps, and records what families paid.", doesKn: "ದಾಖಲೆ ಉಚಿತವಾಗಿ ವಿವರಿಸುತ್ತದೆ, ಹಂತ ತೋರಿಸುತ್ತದೆ, ಕೊಟ್ಟ ಹಣ ದಾಖಲಿಸುತ್ತದೆ." },
  WILL_OR_POA: { en: "A will or power of attorney is disputed", kn: "ಉಯಿಲು ಅಥವಾ ಮುಖತ್ಯಾರನಾಮೆ ವಿವಾದ", verdict: "WARNS",
    doesEn: "A declared will sends the file to an advocate. LiRA cannot judge whether it is genuine.", doesKn: "ಉಯಿಲು ಇದ್ದರೆ ವಕೀಲರಿಗೆ ಕಳುಹಿಸುತ್ತದೆ. ನಿಜವೇ ಎಂದು LiRA ಹೇಳಲಾಗದು." },
  SALE_BY_ONE: { en: "One heir sells what belongs to all", kn: "ಎಲ್ಲರ ಜಮೀನನ್ನು ಒಬ್ಬರೇ ಮಾರುತ್ತಾರೆ", verdict: "WARNS",
    doesEn: "Watchers are told when a file opens. A sale registered outside LiRA is not seen.", doesKn: "ಕಡತ ತೆರೆದಾಗ ಗಮನಿಸುವವರಿಗೆ ತಿಳಿಸುತ್ತದೆ. LiRA ಹೊರಗಿನ ಮಾರಾಟ ಕಾಣುವುದಿಲ್ಲ." },
  UNDIVIDED: { en: "Family parts are not marked on the map", kn: "ಕುಟುಂಬದ ಭಾಗ ನಕ್ಷೆಯಲ್ಲಿಲ್ಲ", verdict: "WARNS",
    doesEn: "It lowers the figures and explains the survey sketch and partition deed.", doesKn: "ಮೊತ್ತ ಕಡಿಮೆ ಮಾಡಿ ಸರ್ವೆ ನಕ್ಷೆ ಮತ್ತು ವಿಭಾಗ ಪತ್ರ ವಿವರಿಸುತ್ತದೆ." },
  SOLD_TWICE: { en: "The same land is sold to several buyers", kn: "ಒಂದೇ ಜಮೀನು ಹಲವರಿಗೆ ಮಾರಾಟ", verdict: "CANNOT",
    doesEn: "Registration happens outside LiRA. Only the registry can stop this.", doesKn: "ನೋಂದಣಿ LiRA ಹೊರಗೆ ನಡೆಯುತ್ತದೆ. ನೋಂದಣಿ ಕಚೇರಿ ಮಾತ್ರ ತಡೆಯಬಲ್ಲದು." },
  OFFICIAL_COLLUSION: { en: "Officials themselves help the fraud", kn: "ಅಧಿಕಾರಿಗಳೇ ವಂಚನೆಗೆ ನೆರವಾಗುತ್ತಾರೆ", verdict: "CANNOT",
    doesEn: "LiRA keeps its own record of who did what, but cannot stop an office from acting.", doesKn: "ಯಾರು ಏನು ಮಾಡಿದರು ಎಂದು LiRA ದಾಖಲಿಸುತ್ತದೆ; ಕಚೇರಿಯನ್ನು ತಡೆಯಲಾಗದು." },
  PARENT_GIFT: { en: "Parents give land away and are then neglected", kn: "ಜಮೀನು ದಾನ ಮಾಡಿದ ಪೋಷಕರ ನಿರ್ಲಕ್ಷ್ಯ", verdict: "CANNOT",
    doesEn: "Gift deeds are outside what LiRA handles. A senior citizens tribunal can cancel some of them.", doesKn: "ದಾನಪತ್ರ LiRA ವ್ಯಾಪ್ತಿಯಲ್ಲಿಲ್ಲ. ಹಿರಿಯ ನಾಗರಿಕರ ನ್ಯಾಯಮಂಡಳಿ ಕೆಲವನ್ನು ರದ್ದುಪಡಿಸಬಹುದು." },
  STOLEN_THUMB: { en: "Thumb prints are copied from registered deeds", kn: "ನೋಂದಾಯಿತ ಪತ್ರಗಳಿಂದ ಹೆಬ್ಬೆಟ್ಟು ನಕಲು", verdict: "WARNS",
    doesEn: "LiRA keeps no thumb print or Aadhaar number. Lock your Aadhaar biometrics in the UIDAI app; report money loss on 1930.", doesKn: "LiRA ಹೆಬ್ಬೆಟ್ಟು ಅಥವಾ ಆಧಾರ್ ಇಡುವುದಿಲ್ಲ. UIDAI ಆ್ಯಪ್‌ನಲ್ಲಿ ಬಯೋಮೆಟ್ರಿಕ್ ಲಾಕ್ ಮಾಡಿ; ಹಣ ಹೋದರೆ 1930ಕ್ಕೆ ಕರೆ ಮಾಡಿ." },
  WASHED_AWAY: { en: "A river or flood takes the land itself", kn: "ನದಿ ಅಥವಾ ಪ್ರವಾಹ ಜಮೀನನ್ನೇ ಕೊಚ್ಚಿಕೊಂಡು ಹೋಗುತ್ತದೆ", verdict: "CANNOT",
    doesEn: "No app can bring land back. Keep copies of every old paper and ask the Tahsildar and free legal aid what the state offers.", doesKn: "ಯಾವ ಆ್ಯಪ್ ಜಮೀನು ಮರಳಿಸದು. ಹಳೆಯ ದಾಖಲೆಗಳ ಪ್ರತಿ ಇಟ್ಟುಕೊಂಡು ತಹಸೀಲ್ದಾರ್ ಮತ್ತು ಉಚಿತ ಕಾನೂನು ನೆರವನ್ನು ಕೇಳಿ." },
  RECORDS_LOST: { en: "The office's own records are burnt or lost", kn: "ಕಚೇರಿಯ ದಾಖಲೆಗಳೇ ಸುಟ್ಟು ಅಥವಾ ಕಳೆದುಹೋಗಿವೆ", verdict: "CANNOT",
    doesEn: "Only the revenue office can rebuild a record. Gather old receipts, deeds and neighbours' papers and take them there with legal aid.", doesKn: "ಕಂದಾಯ ಕಚೇರಿ ಮಾತ್ರ ದಾಖಲೆ ಮರುಸೃಷ್ಟಿಸಬಲ್ಲದು. ಹಳೆಯ ರಸೀದಿ, ಪತ್ರಗಳೊಂದಿಗೆ ಕಾನೂನು ನೆರವು ಪಡೆದು ಹೋಗಿ." },
  OFF_THE_MAP: { en: "The land is missing from the digital record", kn: "ಡಿಜಿಟಲ್ ದಾಖಲೆಯಲ್ಲಿ ಜಮೀನೇ ಇಲ್ಲ", verdict: "CANNOT",
    doesEn: "LiRA cannot add it. Take the old booklet or deed to the village officer and ask in writing for the entry.", doesKn: "LiRA ಸೇರಿಸಲಾಗದು. ಹಳೆಯ ಪುಸ್ತಕ ಅಥವಾ ಪತ್ರ ತೆಗೆದುಕೊಂಡು ಗ್ರಾಮ ಅಧಿಕಾರಿಗೆ ಲಿಖಿತ ಅರ್ಜಿ ಕೊಡಿ." },
  NO_TITLE: { en: "A family has farmed for generations with no paper", kn: "ಯಾವುದೇ ದಾಖಲೆ ಇಲ್ಲದೆ ತಲೆಮಾರುಗಳಿಂದ ಸಾಗುವಳಿ", verdict: "CANNOT",
    doesEn: "LiRA cannot create a title. Free legal aid can say whether any regularisation or forest or tribal right applies.", doesKn: "LiRA ಹಕ್ಕುಪತ್ರ ಸೃಷ್ಟಿಸಲಾಗದು. ಸಕ್ರಮೀಕರಣ ಅಥವಾ ಅರಣ್ಯ, ಬುಡಕಟ್ಟು ಹಕ್ಕು ಅನ್ವಯವೇ ಎಂದು ಉಚಿತ ಕಾನೂನು ನೆರವು ಹೇಳಬಲ್ಲದು." },
  ACQUISITION: { en: "The government is taking the land for a project", kn: "ಯೋಜನೆಗೆ ಸರ್ಕಾರ ಜಮೀನು ಸ್ವಾಧೀನಪಡಿಸುತ್ತದೆ", verdict: "CANNOT",
    doesEn: "LiRA does not track notifications. Read the notice with free legal aid and sign nothing a middleman brings.", doesKn: "LiRA ಅಧಿಸೂಚನೆ ಗಮನಿಸುವುದಿಲ್ಲ. ನೋಟಿಸನ್ನು ಉಚಿತ ಕಾನೂನು ನೆರವಿನೊಂದಿಗೆ ಓದಿ; ಮಧ್ಯವರ್ತಿ ತಂದದ್ದಕ್ಕೆ ಸಹಿ ಮಾಡಬೇಡಿ." },
  TENANCY: { en: "A tenant's claim stands against the land", kn: "ಜಮೀನಿನ ಮೇಲೆ ಗೇಣಿದಾರರ ಹಕ್ಕು ಕೋರಿಕೆ", verdict: "WARNS",
    doesEn: "A recorded tenancy bar is shown to staff and the bank. A tribunal or court decides it.", doesKn: "ದಾಖಲಾದ ಗೇಣಿ ತಡೆಯನ್ನು ಸಿಬ್ಬಂದಿ ಮತ್ತು ಬ್ಯಾಂಕಿಗೆ ತೋರಿಸುತ್ತದೆ. ನ್ಯಾಯಮಂಡಳಿ ಅಥವಾ ನ್ಯಾಯಾಲಯ ನಿರ್ಧರಿಸುತ್ತದೆ." },
  BENEFITS_STOPPED: { en: "Government money stops because the land is in a dead person's name", kn: "ಜಮೀನು ಮೃತರ ಹೆಸರಲ್ಲಿರುವುದರಿಂದ ಸರ್ಕಾರಿ ಹಣ ನಿಲ್ಲುತ್ತದೆ", verdict: "PREPARES",
    doesEn: "It prepares the inheritance application so the names can be changed. The scheme office decides the payment.", doesKn: "ಹೆಸರು ಬದಲಿಸಲು ಉತ್ತರಾಧಿಕಾರ ಅರ್ಜಿ ಸಿದ್ಧಪಡಿಸುತ್ತದೆ. ಹಣವನ್ನು ಯೋಜನೆ ಕಚೇರಿ ನಿರ್ಧರಿಸುತ್ತದೆ." },
  OFFICE_DELAY: { en: "A family waits years at the office and loses hope", kn: "ಕುಟುಂಬ ವರ್ಷಗಟ್ಟಲೆ ಕಚೇರಿಯಲ್ಲಿ ಕಾದು ಭರವಸೆ ಕಳೆದುಕೊಳ್ಳುತ್ತದೆ", verdict: "WARNS",
    doesEn: "It counts the days and names the next office, but cannot make an office act. Anyone in despair can call Tele-MANAS on 14416, free.", doesKn: "ದಿನಗಳನ್ನು ಎಣಿಸಿ ಮುಂದಿನ ಕಚೇರಿ ತೋರಿಸುತ್ತದೆ; ಕಚೇರಿಯನ್ನು ಒತ್ತಾಯಿಸಲಾಗದು. ಹತಾಶರಾದವರು ಟೆಲಿ-ಮನಸ್ 14416ಕ್ಕೆ ಉಚಿತ ಕರೆ ಮಾಡಬಹುದು." },
  NAME_ADDED: { en: "Another body's name appears on the record without the family being told", kn: "ಕುಟುಂಬಕ್ಕೆ ತಿಳಿಸದೆ ದಾಖಲೆಯಲ್ಲಿ ಬೇರೆ ಸಂಸ್ಥೆಯ ಹೆಸರು", verdict: "WARNS",
    doesEn: "It tells the family to read the newest record and mutation register and take free legal aid. It cannot remove an entry.", doesKn: "ಹೊಸ ದಾಖಲೆ ಮತ್ತು ಮ್ಯುಟೇಶನ್ ರಿಜಿಸ್ಟರ್ ಓದಿ ಉಚಿತ ಕಾನೂನು ನೆರವು ಪಡೆಯಲು ಹೇಳುತ್ತದೆ. ನಮೂದು ತೆಗೆಯಲಾಗದು." },
  FOREST_CLAIM: { en: "The forest department and the revenue record disagree", kn: "ಅರಣ್ಯ ಇಲಾಖೆ ಮತ್ತು ಕಂದಾಯ ದಾಖಲೆ ಹೊಂದುವುದಿಲ್ಲ", verdict: "CANNOT",
    doesEn: "Only a joint survey by both departments or a court settles it. Ask for that survey in writing and take free legal aid.", doesKn: "ಎರಡೂ ಇಲಾಖೆಗಳ ಜಂಟಿ ಸರ್ವೆ ಅಥವಾ ನ್ಯಾಯಾಲಯ ಮಾತ್ರ ಬಗೆಹರಿಸುತ್ತದೆ. ಲಿಖಿತವಾಗಿ ಸರ್ವೆ ಕೇಳಿ, ಕಾನೂನು ನೆರವು ಪಡೆಯಿರಿ." },
  ADOPTION: { en: "Whether an adopted or step child inherits is disputed", kn: "ದತ್ತು ಅಥವಾ ಮಲಮಗುವಿನ ಉತ್ತರಾಧಿಕಾರ ವಿವಾದ", verdict: "WARNS",
    doesEn: "It asks about adoption and remarriage and sends such a file to an advocate. It does not decide who counts.", doesKn: "ದತ್ತು ಮತ್ತು ಮರುಮದುವೆ ಬಗ್ಗೆ ಕೇಳಿ ವಕೀಲರಿಗೆ ಕಳುಹಿಸುತ್ತದೆ. ಯಾರು ಸೇರುತ್ತಾರೆ ಎಂದು ನಿರ್ಧರಿಸುವುದಿಲ್ಲ." },
  STATE_RULES: { en: "One state's land law gives a different answer", kn: "ರಾಜ್ಯದ ಭೂ ಕಾನೂನು ಬೇರೆ ಉತ್ತರ ನೀಡುತ್ತದೆ", verdict: "WARNS",
    doesEn: "It names the state's law where known and says an advocate must confirm it.", doesKn: "ತಿಳಿದಿರುವಲ್ಲಿ ರಾಜ್ಯದ ಕಾನೂನು ತೋರಿಸಿ ವಕೀಲರ ದೃಢೀಕರಣ ಬೇಕು ಎನ್ನುತ್ತದೆ." },
} as const satisfies Record<string, Kind>;
export type Situation = keyof typeof situations;

export type SourceType = "NEWS" | "COURT" | "STUDY";
export interface RealCase { id: number; place: string; type: SourceType; tags: Situation[]; happened: string; handled: string; url: string }
const rows: [string, SourceType, Situation[], string, string, string][] = [
  ["Bengaluru", "COURT", ["HEIR_LEFT_OUT", "FORGED_RECORD"], "A family tree and partition deed left out sisters from ancestral land.", "The Supreme Court restored the criminal case.", "https://lawchronicle.com/article/supreme-court-restores-criminal-proceedings-over-alleged-forged-family-tree-and-partition-deed-rules-civil-suit-is-no-bar"],
  ["Karnataka", "COURT", ["HEIR_LEFT_OUT", "FORGED_RECORD"], "A fake family tree was allegedly used to claim property.", "The High Court refused to quash the criminal case.", "https://www.etvbharat.com/kn/state/high-court-refuses-to-quash-case-over-fake-family-tree-property-grab-kas26120902665"],
  ["Devanahalli", "NEWS", ["HEIR_LEFT_OUT", "IMPERSONATION"], "A sister's signature was allegedly forged to take compensation for family land.", "She went to the civil court and the police.", "https://www.deccanherald.com/amp/story/india%2Fkarnataka%2Fbengaluru%2Facharyas-gunman-accused-forgery-2576068"],
  ["Bidadi", "NEWS", ["DEAD_NAME", "FORGED_RECORD"], "Records still in dead owners' names were allegedly used with fake family papers to claim compensation.", "Two police complaints were registered.", "https://newsnext.live/karnataka/bidadi-township-land-scam-attempt-involving-fake-family-records/"],
  ["Mysuru", "NEWS", ["FALSE_DEATH", "OFFICIAL_COLLUSION"], "A fake death certificate and family tree were used to change property records.", "A revenue inspector and two village officers were suspended.", "https://starofmysore.com/issuance-of-fake-death-certificate-family-tree-former-t-narasipur-revenue-inspector-two-village-administrative-officers-suspended/"],
  ["Palampur", "NEWS", ["FALSE_DEATH"], "A death was recorded for an owner with no record of dying, and the land was moved.", "The matter was taken up as a scam.", "https://www.tribuneindia.com/news/himachal/palampur-land-scam-fake-death-certificate-used-to-claim-disputed-land"],
  ["Mumbai", "NEWS", ["FALSE_DEATH"], "A forged death certificate was allegedly used to sell a living husband's flat.", "Police arrested the seller.", "https://newskarnataka.com/india/woman-held-for-allegedly-selling-husbands-flat-with-fake-death-certificate/12092026/"],
  ["Uttar Pradesh", "NEWS", ["FALSE_DEATH", "OFFICIAL_COLLUSION"], "Relatives had living landowners declared dead to take their land.", "Victims formed an association and fought for years to be recorded as alive.", "https://en.wikipedia.org/wiki/Uttar_Pradesh_Association_of_Dead_People"],
  ["Belagavi", "NEWS", ["IMPERSONATION", "DEAD_NAME"], "Land of a woman dead for over twenty years was transferred as if she were alive.", "A relative in another city noticed; police made an arrest.", "https://www.etvbharat.com/en/!state/karnataka-gang-impersonates-woman-died-20-years-ago-transfers-land-in-her-name-enn25020700588"],
  ["Karnataka", "COURT", ["IMPERSONATION", "FORGED_RECORD"], "An elderly woman said impostors used her identity to make a sale deed for her land.", "Taken to the High Court in 2026.", "https://indiankanoon.org/doc/175826641/"],
  ["Bengaluru", "NEWS", ["IMPERSONATION"], "People posing as an owner's relatives allegedly sold the land.", "Police made arrests.", "https://www.deccanherald.com/india/karnataka/bengaluru/ten-arrested-separate-cases-cheating-2418774"],
  ["Bengaluru", "NEWS", ["FORGED_RECORD", "OFFICIAL_COLLUSION"], "A forged family tree, death certificate and grant papers were used to take trust land.", "Police arrested several people including officials.", "https://www.thehansindia.com/karnataka/11-held-for-forging-documents-to-grab-rs-120-crore-adichunchanagiri-mutt-land-1097738"],
  ["Bengaluru", "NEWS", ["FORGED_RECORD", "HIDDEN_LOAN"], "A forged RTC and sale deed were used to get a cooperative bank loan.", "Found when repayment stopped; police case against the borrower and a former manager.", "https://www.thehansindia.com/news/cities/bengaluru/fake-site-documents-used-to-secure-70-lakh-loan-fir-filed-against-borrower-former-bank-officials-1085889"],
  ["Udupi", "NEWS", ["FORGED_RECORD"], "A forged sale deed for another person's land was mortgaged to a farm society.", "Members checked with offices; arrests followed.", "https://www.daijiworld.com/index.php/news/newsDisplay?newsID=1290086"],
  ["Byndoor", "NEWS", ["FORGED_RECORD", "HIDDEN_LOAN"], "Fabricated land records were allegedly given to a bank for another loan.", "Police case registered.", "https://daijiworld.com/news/newsDisplay?newsID=1337829"],
  ["Gadag", "NEWS", ["LOAN_TRAP"], "A farming family says lenders registered a sale deed for five acres instead of a mortgage.", "Complaint to the police.", "https://www.thehansindia.com/karnataka/moneylenders-seize-5-acre-land-worth-crores-over-rs-17-lakh-loan-1089260"],
  ["India", "COURT", ["LOAN_TRAP"], "A person said a registered sale deed was only security for a loan.", "The Supreme Court said the one claiming this must prove it with strong evidence.", "https://tarungaur.in/mediacenter/mallika-v-r-nallathambi-supreme-court-reaffirms-the-heavy-burden-on-parties-claiming-loan-security-over-registered-sale-deeds/"],
  ["Karnataka", "COURT", ["MINOR_SHARE"], "A father sold three minor sons' plot without court permission.", "The Supreme Court held the sons could reject the sale by their conduct.", "https://rawlaw.in/supreme-court-minor-can-repudiate-guardians-sale-by-conduct-no-need-for-separate-suit-to-set-aside-voidable-transaction-court-restores-trial-courts-decr/"],
  ["Karnataka", "NEWS", ["DENIED_SHARE", "DEAD_NAME"], "The revenue minister said many inheritance changes stall because men deny women their share.", "A drive to update records at the village.", "https://www.deccanherald.com/india/karnataka/kin-denying-women-land-share-karnataka-minister-krishna-byre-gowda-3895511"],
  ["Karnataka", "COURT", ["SECOND_FAMILY"], "A half-brother contested a share for a daughter of a second marriage.", "The High Court kept her quarter share.", "https://www.scconline.com/blog/post/2026/11/02/inheritance-rights-daughter-from-void-marriage-section-16-hma-karnataka-hc/"],
  ["Karnataka", "COURT", ["GRANTED_LAND"], "Land granted to a Scheduled Caste family had been sold.", "The sale was set aside and the land restored; the High Court agreed.", "https://courtbook.in/posts/karnataka-high-court-dismisses-writ-petition-challenging-land-sale-annulment-under-ptcl-act-clarifies-scope-of-prior-permission-and-restoration-rights"],
  ["Karnataka", "COURT", ["GRANTED_LAND", "WILL_OR_POA"], "Granted land was moved through a power of attorney.", "The High Court treated this as a transfer and upheld restoration to the heirs.", "https://courtbook.in/posts/karnataka-high-court-upholds-land-restoration-to-sc-st-heirs-rejects-82-year-olds-petition-against-deputy-commissioner"],
  ["Nagamangala", "NEWS", ["GOVT_LAND", "OFFICIAL_COLLUSION"], "Government land was given away with fake grant papers and altered records.", "The Lokayukta opened a case; officials were arrested.", "https://www.countryandpolitics.in/2026/01/14/lokayukta-registers-suo-motu-case-over-rs-200-crore-government-land-scam-in-nagamangala/"],
  ["Mandya", "NEWS", ["GOVT_LAND", "OFFICIAL_COLLUSION"], "Grazing land was allegedly handed out on forged records.", "The Lokayukta investigated revenue staff.", "https://www.thehansindia.com/karnataka/revenue-officials-land-mafia-grabbed-1000-acres-in-mandya-scam-says-lokayukta-1079256"],
  ["Harohalli", "NEWS", ["GOVT_LAND", "OFFICIAL_COLLUSION"], "Government land was allegedly taken with the help of officials.", "Criminal action was approved against fifteen officials.", "https://organiser.org/2026/06/13/358068/politics/rs-108-crore-government-land-scam-criminal-action-approved-against-15-officials-after-five-month-delay/"],
  ["Tumakuru", "NEWS", ["BRIBE", "DEAD_NAME"], "A village officer was allegedly paid for an inheritance khata.", "The Lokayukta set a trap and arrested the officer.", "https://thebengalurulive.com/lokayukta-traps-madhugiri-revenue-official-nagesh-over-alleged-30000-bribe/"],
  ["Sidlaghatta", "NEWS", ["BRIBE", "DEAD_NAME"], "Money was allegedly taken to register an inheritance khata.", "The Lokayukta trapped the staff member.", "https://thebengalurulive.com/lokayukta-traps-sidlaghatta-cmc-staffer-ex-councillor-over-alleged-rs-25000-khata-bribe/"],
  ["Shivamogga", "NEWS", ["BOUNDARY"], "A fight over the only path to fields ended in killings.", "A criminal case went to court.", "https://www.deccanherald.com/india/karnataka/three-brothers-killed-over-road-2272180"],
  ["Vijayapura", "NEWS", ["COURT_CASE", "BOUNDARY"], "A long land row between families ended in six deaths.", "Police case.", "https://organiser.org/2026/05/30/355778/bharat/bloodbath-in-karnatakas-vijayapura-six-murdered-in-cold-blood-over-25-acre-land-row-bhima-belt-on-edge/"],
  ["Madurai", "COURT", ["ABSENT_HEIR", "WILL_OR_POA"], "A man abroad let a brother sell his land under a power of attorney and sued years later.", "Dismissed as too late.", "https://66mgroad.com/guides/nri-poa-brother-sold-property-claim-time-barred-madras-high-court-sep-2026"],
  ["Delhi", "COURT", ["ABSENT_HEIR"], "A brother who had long left the home was said to have no right.", "The High Court held that absence alone does not end ownership.", "https://rawlaw.in/brother-leaves-family-home-in-1993-sister-in-law-claims-exclusive-possession-delhi-high-court-says-long-absence-does-not-extinguish-co-owners-property-rights/"],
  ["India", "COURT", ["SALE_BY_ONE"], "One family member sold property that several heirs held.", "The Supreme Court said each could sell only their own share.", "https://66mgroad.com/guides/nri-inheritance-tenants-in-common-supreme-court-jul-2026"],
  ["Udupi", "COURT", ["WILL_OR_POA", "HEIR_LEFT_OUT"], "A wife and children called a will forged after it left them out.", "The Supreme Court upheld the will.", "https://www.scconline.com/blog/post/2026/05/28/sc-upholds-validity-of-will-despite-exclusion-of-natural-heirs/"],
  ["Karnataka", "COURT", ["WILL_OR_POA", "DEAD_NAME"], "A case was filed in a dead man's name through a power of attorney holder.", "The High Court dismissed the heirs' plea.", "https://indialegallive.com/constitutional-law-news/courts-news/karnataka-high-court-dismisses-legal-heirs-plea-after-finding-1993-writ-was-filed-in-name-of-deceased-person/"],
  ["Bengaluru", "NEWS", ["SOLD_TWICE", "OFFICIAL_COLLUSION"], "The same sites were sold to several buyers across gram panchayats.", "Thousands of complaints and a department inquiry.", "https://www.thenewsminute.com/article/karnataka-builders-politicians-and-officers-sell-same-plots-several-people-rs-400-crore-scam"],
  ["Karnataka", "COURT", ["PARENT_GIFT"], "A mother gave flats to daughters who then did not care for her.", "The High Court upheld cancelling the gift deeds.", "https://www.livelaw.in/amp/high-court/karnataka-high-court/karnataka-high-court-upholds-cancellation-gift-deed-561205"],
  ["Karnataka", "NEWS", ["DEAD_NAME"], "Lakhs of holdings still stand in the names of people who have died.", "A campaign to find heirs and update records.", "https://thesouthfirst.com/karnataka/bhoo-guarantee-karnatakas-push-to-clean-up-land-records-grant-ownership/"],
  ["Gujarat", "STUDY", ["DEAD_NAME"], "Some owners found mutation tedious and had not applied after inheriting.", "Recorded in a draft government evaluation.", "https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/2025073023633126.pdf"],
  ["Bihar", "STUDY", ["DEAD_NAME", "BRIBE"], "Many did not know about mutation; others found it costly and slow.", "Recorded in a draft government evaluation.", "https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/202507301204050224.pdf"],
  ["Haryana", "STUDY", ["DEAD_NAME"], "Inheritance change had not been done for about a third of parcels.", "Recorded in a draft government evaluation.", "https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/20250730400513566.pdf"],
  ["Karnataka", "STUDY", ["COURT_CASE"], "In two villages, 9% of parcels had a court case but the record noted it in only 1%.", "Draft study recommends linking courts to records.", "https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/20250730596089689.pdf"],
  ["Karnataka", "STUDY", ["HIDDEN_LOAN"], "Many village loans, especially from farm societies, did not show on the record.", "Draft study.", "https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/20250730596089689.pdf"],
  ["Karnataka", "STUDY", ["UNDIVIDED"], "Families farm separate parts by understanding; the map does not show them.", "Draft study: partition is seen as slow and costly.", "https://cdnbbsr.s3waas.gov.in/s3d69116f8b0140cdeb1f99a4d5096ffe4/uploads/2025/07/20250730596089689.pdf"],
  ["Haryana", "NEWS", ["STOLEN_THUMB"], "Police warned that thumb prints copied from sale deeds on a state website were used to empty bank accounts.", "Police asked that only the first page of deeds be published.", "https://www.devdiscourse.com/article/headlines/2034977-fingerprints-cloned-from-sale-deeds-used-to-siphon-money-off-bank-accounts-warns-haryana-police"],
  ["Karnataka", "NEWS", ["STOLEN_THUMB"], "Biometric payment fraud was linked to details taken from published registration papers.", "Police cases registered.", "https://www.deccanherald.com/amp/story/india%2Fkarnataka%2Fbengaluru%2Frise-in-aadhaar-biometric-fraud-keeps-cops-on-their-toes-2761219"],
  ["West Bengal", "NEWS", ["STOLEN_THUMB"], "Deeds on a public portal showed clear thumb prints and identity numbers.", "The state began hiding them.", "https://www.medianama.com/2023/10/223-aadhaar-enabled-payment-system-fraud-kolkata/"],
  ["Assam", "NEWS", ["WASHED_AWAY"], "A widow's papers for land swept away by the river were turned down.", "Officials said records of lost land prove nothing.", "https://dialogue.earth/en/?p=20028426"],
  ["Assam", "NEWS", ["NO_TITLE", "WASHED_AWAY"], "Riverbank communities without title deeds struggle to reclaim land after floods.", "A state scheme sorts families by what they lost.", "https://www.preventionweb.net/news/run-rebuild-repeat-floods-eat-away-indias-indigenous-land"],
  ["Karnataka", "NEWS", ["RECORDS_LOST"], "A village's land records burnt and residents could not prove ownership.", "They were still trying to rebuild their claim.", "https://www.deccanherald.com/india/karnataka/ramachandrapura-fight-reclaim-lost-land-2388808"],
  ["Jammu and Kashmir", "NEWS", ["RECORDS_LOST"], "Revenue records of two villages burnt with the house that held them.", "The loss was reported in the press.", "https://www.tribuneindia.com/news/archive/j-k/two-villages-revenue-records-gutted-589759"],
  ["Madhya Pradesh", "NEWS", ["OFF_THE_MAP"], "Farmers with old land booklets found their parcels missing from the digital record and lost access to subsidies.", "Reported by the press.", "https://scroll.in/article/1093950/scroll_in"],
  ["Devanahalli", "NEWS", ["ACQUISITION"], "Notices under an old acquisition order reached farmers, and middlemen were said to use their confusion.", "Farmers protested.", "https://www.thenewsminute.com/karnataka/kiadb-land-notices-trigger-fear-among-devanahalli-farmers-again"],
  ["Bidadi", "NEWS", ["ACQUISITION"], "Landowners objected to their land being taken for a township.", "Fourteen owners went to the High Court.", "https://deccanherald.com/india/karnataka/fourteen-landowners-move-karnataka-hc-challenging-bidadi-township-project-4099092"],
  ["Goa", "NEWS", ["BENEFITS_STOPPED","DEAD_NAME"], "Farmers were left out of PM-Kisan because inherited land had not been entered in their names.", "Reported as affecting many thousands.", "https://thegoan.net/goa-news/thousands-of-goas-landless-farmers-denied-pm-kisan-aid/127209.html"],
  ["Madhya Pradesh", "NEWS", ["BENEFITS_STOPPED","FALSE_DEATH"], "Living farmers were recorded as dead and had to prove they were alive to get aid.", "Reported by the press.", "https://www.freepressjournal.in/bhopal/pm-kisan-row-farmers-forced-to-prove-they-are-alive-for-aid-across-bhopal"],
  ["Mysuru", "NEWS", ["OFFICE_DELAY"], "An elderly farmer had sought a khata for eight years and tried to end his life at a government office.", "Officials promised the khata within days.", "https://newsable.asianetnews.com/karnataka-news/mysuru-farmer-in-critical-condition-after-consuming-poison-over-land-record-delay-articleshow-xa8pgg3"],
  ["Mandya", "NEWS", ["OFFICE_DELAY"], "A farmer died outside a district office after repeated visits over a land dispute.", "A minister sought a report.", "https://newsable.asianetnews.com/karnataka-news/karnataka-farmer-dies-land-dispute-mandya-articleshow-p6vbu55"],
  ["Chikkaballapur", "NEWS", ["OFFICE_DELAY"], "A farmer refused ownership rights by revenue officers took his own life.", "Protests followed.", "https://www.thenewsminute.com/article/tension-chikkaballapur-farmer-denied-land-ownership-dies-two-days-after-suicide-attempt"],
  ["Maddur", "NEWS", ["BRIBE","OFFICE_DELAY"], "A farmer said an official again demanded a bribe to change a khata.", "He appealed to the President.", "https://deccanherald.com/amp/story/india%2Fkarnataka%2Funable-to-pay-bribe-farmer-from-karnatakas-maddur-seeks-presidents-euthanasia-nod-970402.html"],
  ["Vijayapura", "NEWS", ["NAME_ADDED"], "Farmers found land they call ancestral claimed as Waqf property, with notices to leave.", "Protests; the government moved to withdraw notices and review entries.", "https://www.thehansindia.com/karnataka/shock-and-anger-as-vijayapura-farmers-discover-ancestral-lands-registered-as-waqf-property-917303"],
  ["Vijayapura", "NEWS", ["NAME_ADDED"], "A board's name was reported entered in land records overnight.", "A review of recent record changes was ordered.", "https://www.businesstoday.in/india/story/waqfs-name-was-inserted-overnight-shocking-revelation-in-waqf-boards-claim-on-1500-acres-of-land-in-vijayapura-451790-2024-10-28"],
  ["Kolar", "NEWS", ["FOREST_CLAIM"], "Forest evictions were disputed because the joint survey was contested.", "Legislators asked for a pause until a joint survey.", "https://www.deccanherald.com/india/karnataka/lawmakers-rebuke-forest-depts-forced-evictions-in-kolar-3631964"],
  ["Karnataka", "NEWS", ["FOREST_CLAIM"], "Over two hundred farming families faced eviction from land claimed as forest.", "They sought justice from the authorities.", "https://www.thenewsminute.com/karnataka/why-211-farming-families-facing-eviction-karnataka-are-seeking-justice-153031"],
  ["Delhi", "COURT", ["STATE_RULES","DENIED_SHARE"], "A married daughter relied on an old mutation entry in her name for farm land.", "The High Court held the entry gave her no right under the Delhi land law.", "https://lawbeat.in/news-updates/mutation-entries-cannot-override-succession-rules-under-dlra-delhi-high-court-1591520"],
  ["Delhi", "COURT", ["ADOPTION","STATE_RULES"], "A stepson claimed his stepmother's farm land.", "The High Court held he could not inherit it under the Delhi land law.", "https://ksandk.com/news/delhi-hc-stepson-stepmother-agricultural-land/"],
  ["Uttar Pradesh", "COURT", ["ADOPTION"], "A man claimed land as the adopted son of a childless co-owner on a registered deed.", "The High Court said the registered deed could not be brushed aside.", "https://www.verdictum.in/court-updates/high-courts/allahabad-high-court/ram-kumar-v-narain-ors-2025ahclko79752-adoption-deed-hindu-adoption-1602602"],
];
export const realCases: RealCase[] = rows.map(([place, type, tags, happened, handled, url], i) => ({ id: i + 1, place, type, tags, happened, handled, url }));

/** The first tag is what the case is mainly about. */
export const verdictOf = (item: RealCase) => situations[item.tags[0]!].verdict;

export interface FileSigns {
  people: { alive: string; contactStatus: string; minor: boolean }[]; reasons: string[]; exceptions: string[];
  deadName: boolean; will: boolean; divided: boolean; loanWanted: boolean;
}
/** Which of these situations the open file shows signs of. Codes only; no model decides this. */
export function situationsOf(file: FileSigns): Situation[] {
  const has = (...parts: string[]) => file.reasons.some(reason => parts.some(part => reason.includes(part))) || file.exceptions.some(code => parts.includes(code));
  const status = (...wanted: string[]) => file.people.some(person => wanted.includes(person.contactStatus));
  const found: [boolean, Situation][] = [
    [has("FAMILY_TREE_MISMATCH", "RECORD_NAMES_MORE_HEIRS", "WATCHLIST", "POSSIBLE_MISSING_HEIR", "HEARD_DISPUTED"), "HEIR_LEFT_OUT"],
    [file.people.some(person => person.alive === "REPORTED_DECEASED"), "FALSE_DEATH"],
    [status("OBJECTION_PENDING", "PENDING_PRIVATE_CONFIRMATION") || has("SAME_DAY"), "DENIED_SHARE"],
    [file.people.some(person => person.minor), "MINOR_SHARE"],
    [has("ptclGrant", "ptclNoPermission"), "GRANTED_LAND"],
    [has("gomala", "bagairHukum", "inamUnregranted"), "GOVT_LAND"],
    [has("civilSuit", "COURT_STAY"), "COURT_CASE"],
    [has("boundaryDispute"), "BOUNDARY"],
    [status("NOT_STARTED", "IN_PROGRESS", "NOT_REACHED_NOT_INFORMED"), "ABSENT_HEIR"],
    [file.deadName, "DEAD_NAME"],
    [has("SHARED_NUMBER"), "IMPERSONATION"],
    [has("forgerySuspected", "FRAUD"), "FORGED_RECORD"],
    [file.loanWanted, "LOAN_TRAP"],
    [file.will, "WILL_OR_POA"],
    [!file.divided, "UNDIVIDED"],
    [has("tenancyBar"), "TENANCY"],
    [file.deadName, "BENEFITS_STOPPED"],
  ];
  return found.filter(([yes]) => yes).map(([, code]) => code);
}

/** Cases sharing the most signs with this file, court and news reports before studies. */
export function similarCases(found: Situation[], limit = 4) {
  return realCases.map(item => ({ item, score: item.tags.filter(tag => found.includes(tag)).length + (found.includes(item.tags[0]!) ? 1 : 0) + (item.type === "STUDY" ? -0.5 : 0) }))
    .filter(row => row.score > 0).sort((a, b) => b.score - a.score || a.item.id - b.item.id).slice(0, limit).map(row => row.item);
}
