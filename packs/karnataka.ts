import type { Goal, Help, Locale, Pack, Question } from "../packages/contracts/model.js";

export const locality = "ka-demo";
export const fixturePack = (day: string, expires: string): Pack => ({
  locality, version: "ka-fictional-v1", validFrom: day, validUntil: expires, checkedOn: day,
  publisher: "fictional-publisher", reviewer: "fictional-independent-reviewer",
  sourceRef: "FICTIONAL_KARNATAKA_PROCEDURE_V1", synthetic: true,
  lender: { code: "DEMO-COOP", label: "Fictional Cooperative Desk", product: "Agricultural enquiry", validUntil: expires },
  allowedActions: ["ISSUE_PACKET", "SANDBOX_QUESTION"], sourceMaxDays: 180, comparableMaxDays: 365,
  officeRoutes: {
    inherit: {
      en: { name: "Fictional Revenue Enquiry Desk", walkIn: "Demo Record Hall, counter 1", hours: "Confirm the demonstration schedule on arrival." },
      kn: { name: "ಕಾಲ್ಪನಿಕ ಕಂದಾಯ ವಿಚಾರಣಾ ಕೌಂಟರ್", walkIn: "ಮಾದರಿ ದಾಖಲೆ ಭವನ, ಕೌಂಟರ್ ೧", hours: "ಬಂದ ನಂತರ ಮಾದರಿ ಸಮಯವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ." },
    },
    sell: {
      en: { name: "Fictional Registration and Survey Enquiry Desk", walkIn: "Demo Record Hall, counter 2", hours: "Confirm the demonstration schedule on arrival." },
      kn: { name: "ಕಾಲ್ಪನಿಕ ನೋಂದಣಿ ಮತ್ತು ಸರ್ವೇ ವಿಚಾರಣಾ ಕೌಂಟರ್", walkIn: "ಮಾದರಿ ದಾಖಲೆ ಭವನ, ಕೌಂಟರ್ ೨", hours: "ಬಂದ ನಂತರ ಮಾದರಿ ಸಮಯವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ." },
    },
    borrow: {
      en: { name: "Fictional Cooperative Enquiry Desk", walkIn: "Demo Record Hall, counter 3", hours: "Confirm the demonstration schedule on arrival." },
      kn: { name: "ಕಾಲ್ಪನಿಕ ಸಹಕಾರಿ ವಿಚಾರಣಾ ಕೌಂಟರ್", walkIn: "ಮಾದರಿ ದಾಖಲೆ ಭವನ, ಕೌಂಟರ್ ೩", hours: "ಬಂದ ನಂತರ ಮಾದರಿ ಸಮಯವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ." },
    },
  },
});
export const demoHelp: Help = {
  locality, version: "walk-in-fictional-v1", checkedOn: "2026-12-09", validUntil: "2027-12-09", synthetic: true,
  primary: {
    en: { name: "Fictional Independent Help Desk", walkIn: "Demo Civic Hall, ground floor. Ask for a private walk-in conversation.", hours: "Demo schedule: Monday to Friday, 10:00–16:00" },
    kn: { name: "ಕಾಲ್ಪನಿಕ ಸ್ವತಂತ್ರ ಸಹಾಯ ಕೇಂದ್ರ", walkIn: "ಮಾದರಿ ನಾಗರಿಕ ಭವನದ ನೆಲಮಹಡಿ. ಖಾಸಗಿಯಾಗಿ ಮಾತನಾಡಲು ಕೇಳಿ.", hours: "ಮಾದರಿ ಸಮಯ: ಸೋಮವಾರದಿಂದ ಶುಕ್ರವಾರ, ಬೆಳಿಗ್ಗೆ ೧೦ರಿಂದ ಸಂಜೆ ೪ರವರೆಗೆ" },
  },
  alternate: {
    en: { name: "Fictional Neutral Information Counter", walkIn: "Demo Library entrance. Ask for the current public directory in person.", hours: "Demo schedule: Tuesday to Saturday, 10:00–16:00" },
    kn: { name: "ಕಾಲ್ಪನಿಕ ತಟಸ್ಥ ಮಾಹಿತಿ ಕೌಂಟರ್", walkIn: "ಮಾದರಿ ಗ್ರಂಥಾಲಯದ ಪ್ರವೇಶದ್ವಾರ. ಸದ್ಯದ ಸಾರ್ವಜನಿಕ ಸಂಪರ್ಕ ಪಟ್ಟಿಯನ್ನು ಖುದ್ದಾಗಿ ಕೇಳಿ.", hours: "ಮಾದರಿ ಸಮಯ: ಮಂಗಳವಾರದಿಂದ ಶನಿವಾರ, ಬೆಳಿಗ್ಗೆ ೧೦ರಿಂದ ಸಂಜೆ ೪ರವರೆಗೆ" },
  },
};
export const genericAlternate = {
  en: { name: "Public information counter", walkIn: "Ask in person for the current public directory and a private conversation.", hours: "Confirm hours before travelling." },
  kn: { name: "ಸಾರ್ವಜನಿಕ ಮಾಹಿತಿ ಕೌಂಟರ್", walkIn: "ಸದ್ಯದ ಸಾರ್ವಜನಿಕ ಸಂಪರ್ಕ ಪಟ್ಟಿಯನ್ನು ಮತ್ತು ಖಾಸಗಿ ಮಾತುಕತೆಯನ್ನು ಖುದ್ದಾಗಿ ಕೇಳಿ.", hours: "ಪ್ರಯಾಣಕ್ಕೂ ಮೊದಲು ಸಮಯವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ." },
};
export const goalTitle: Record<Goal, Record<Locale, string>> = {
  inherit: { en: "Inheritance enquiry", kn: "ವಾರಸುದಾರಿಕೆ ವಿಚಾರಣೆ" },
  sell: { en: "Sale and boundary enquiry", kn: "ಮಾರಾಟ ಮತ್ತು ಗಡಿ ವಿಚಾರಣೆ" },
  borrow: { en: "Lender enquiry", kn: "ಸಾಲದಾತರ ಬಳಿ ವಿಚಾರಣೆ" },
};
export const nextStep: Record<Question, Record<Locale, string>> = {
  ASK_REVENUE_REQUIREMENTS: { en: "Ask the revenue office which current records are required for the inheritance enquiry.", kn: "ವಾರಸುದಾರಿಕೆ ವಿಚಾರಣೆಗೆ ಈಗ ಯಾವ ದಾಖಲೆಗಳು ಬೇಕು ಎಂದು ಕಂದಾಯ ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ." },
  ASK_SURVEY_REQUIREMENTS: { en: "Ask the registration and survey desks how to check the parcel, deed, charges and boundary records.", kn: "ಜಮೀನಿನ ಸಂಖ್ಯೆ, ಕ್ರಯಪತ್ರ, ಋಣಭಾರ ಮತ್ತು ಗಡಿ ದಾಖಲೆಗಳನ್ನು ಹೇಗೆ ಪರಿಶೀಲಿಸಬೇಕು ಎಂದು ನೋಂದಣಿ ಮತ್ತು ಸರ್ವೇ ಕಚೇರಿಗಳಲ್ಲಿ ಕೇಳಿ." },
  ASK_LENDER_REQUIREMENTS: { en: "Ask the lender for its current product checklist and which records it will review.", kn: "ಈಗ ಅನ್ವಯಿಸುವ ಪಟ್ಟಿ ಮತ್ತು ಯಾವ ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ ಎಂದು ಸಾಲದಾತರನ್ನು ಕೇಳಿ." },
};
export const words = {
  en: {
    advisory: "Advisory packet", draft: "Dated questions", synthetic: "Fictional demonstration",
    limits: "Use these questions at the appropriate office. Title, heirship, filing, eligibility and any appraisal are determined by the competent authority.",
    receipt: "Local desk receipt", help: "Independent walk-in help", alternate: "Alternate walk-in route",
    readback: "Ask staff to read the lines and numbers aloud. Ask to repeat or pause at any time.",
    teachBack: "In your own words, what will you ask at the next desk?",
    noPhone: "Ask for a paper copy and take it with you. A phone is optional.",
    unknown: "Ask the desk to check this item against the source before relying on it.",
    dash: "Fee and official process details can be checked at the office.",
    uncertainty: "Open questions", sources: "Sources and dates", value: "Indicative registered-price range",
    noValue: "Ask a qualified appraiser about property value.", guidance: "Ask separately for dated government guidance and, if required, a qualified appraisal.",
  },
  kn: {
    advisory: "ಮಾರ್ಗದರ್ಶನ ಪತ್ರ", draft: "ದಿನಾಂಕದೊಂದಿಗೆ ಕೇಳಬೇಕಾದ ಪ್ರಶ್ನೆಗಳು", synthetic: "ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ",
    limits: "ಈ ಪ್ರಶ್ನೆಗಳನ್ನು ಸಂಬಂಧಿಸಿದ ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ. ಹಕ್ಕು, ವಾರಸುದಾರಿಕೆ, ಅರ್ಜಿ, ಅರ್ಹತೆ ಮತ್ತು ಮೌಲ್ಯವನ್ನು ಸಂಬಂಧಿಸಿದ ಪ್ರಾಧಿಕಾರ ನಿರ್ಧರಿಸುತ್ತದೆ.",
    receipt: "ಸ್ಥಳೀಯ ಕಚೇರಿಯ ಸ್ವೀಕೃತಿ", help: "ಸ್ವತಂತ್ರ ನೇರ ಸಹಾಯ", alternate: "ಪರ್ಯಾಯ ನೇರ ಸಹಾಯ",
    readback: "ಸಾಲುಗಳನ್ನು ಮತ್ತು ಸಂಖ್ಯೆಗಳನ್ನು ಓದಿ ಹೇಳಲು ಸಿಬ್ಬಂದಿಯನ್ನು ಕೇಳಿ. ಮತ್ತೆ ಹೇಳಲು ಅಥವಾ ವಿರಾಮಕ್ಕೆ ಯಾವಾಗ ಬೇಕಾದರೂ ಕೇಳಿ.",
    teachBack: "ಮುಂದಿನ ಕಚೇರಿಯಲ್ಲಿ ಏನು ಕೇಳುತ್ತೀರಿ ಎಂದು ನಿಮ್ಮ ಮಾತಿನಲ್ಲಿ ಹೇಳಿ.",
    noPhone: "ಕಾಗದದ ಪ್ರತಿಯನ್ನು ಕೇಳಿ ನಿಮ್ಮೊಂದಿಗೆ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ. ಫೋನ್ ಅಗತ್ಯವಿಲ್ಲ.",
    unknown: "ಈ ಅಂಶವನ್ನು ಬಳಸುವ ಮೊದಲು ಮೂಲ ದಾಖಲೆಯನ್ನು ನೋಡಿ ಪರಿಶೀಲಿಸಲು ಕೇಳಿ.",
    dash: "ಶುಲ್ಕ ಮತ್ತು ಅಧಿಕೃತ ಪ್ರಕ್ರಿಯೆಯ ವಿವರಗಳನ್ನು ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ.",
    uncertainty: "ಬಗೆಹರಿಯದ ಪ್ರಶ್ನೆಗಳು", sources: "ಮೂಲ ದಾಖಲೆಗಳು ಮತ್ತು ದಿನಾಂಕಗಳು", value: "ಮಾರಾಟ ದಾಖಲೆಗಳ ಆಧಾರದ ಅಂದಾಜು ಶ್ರೇಣಿ",
    noValue: "ಆಸ್ತಿಯ ಮೌಲ್ಯದ ಬಗ್ಗೆ ಅರ್ಹ ಮೌಲ್ಯಮಾಪಕರನ್ನು ಕೇಳಿ.", guidance: "ದಿನಾಂಕವಿರುವ ಸರ್ಕಾರಿ ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ಅಗತ್ಯವಿದ್ದರೆ ಅರ್ಹ ಮೌಲ್ಯಮಾಪನವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಕೇಳಿ.",
  },
} as const;
export const sourceLabels: Record<string, Record<Locale, string>> = {
  RTC: { en: "Record of rights (RTC)", kn: "ಪಹಣಿ (ಆರ್‌ಟಿಸಿ)" },
  MUTATION: { en: "Mutation record", kn: "ಹಕ್ಕು ಬದಲಾವಣೆ ದಾಖಲೆ" },
  RELATIONSHIP: { en: "Relationship record", kn: "ಸಂಬಂಧದ ದಾಖಲೆ" },
  DEED: { en: "Deed", kn: "ಕ್ರಯಪತ್ರ" },
  ENCUMBRANCE: { en: "Encumbrance record", kn: "ಋಣಭಾರ ದಾಖಲೆ" },
  SKETCH: { en: "Survey sketch", kn: "ಸರ್ವೇ ನಕ್ಷೆ" },
  NOTICE: { en: "Notice", kn: "ನೋಟಿಸ್" },
  OFFICIAL_STATUS: { en: "Official status record", kn: "ಅಧಿಕೃತ ಸ್ಥಿತಿಯ ದಾಖಲೆ" },
  SALE_COMPARABLE: { en: "Comparable completed sale record", kn: "ಹೋಲಿಸಬಹುದಾದ ಪೂರ್ಣಗೊಂಡ ಮಾರಾಟದ ದಾಖಲೆ" },
};
export const fieldLabels: Record<string, Record<Locale, string>> = {
  PARCEL: { en: "Survey / parcel number", kn: "ಜಮೀನಿನ ಸರ್ವೇ ಸಂಖ್ಯೆ" },
  EXTENT: { en: "Area", kn: "ವಿಸ್ತೀರ್ಣ" },
  HOLDER: { en: "Recorded holder", kn: "ದಾಖಲೆಯಲ್ಲಿರುವ ಹಕ್ಕುದಾರ" },
  VILLAGE: { en: "Village", kn: "ಗ್ರಾಮ" },
  RELATIONSHIP: { en: "Relationship", kn: "ಸಂಬಂಧ" },
  ENCUMBRANCE: { en: "Encumbrance", kn: "ಋಣಭಾರ" },
  BOUNDARY: { en: "Boundary", kn: "ಗಡಿ" },
};

