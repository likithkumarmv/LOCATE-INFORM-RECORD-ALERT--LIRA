/** What the call says, per language. Keypad answers only; numbers in the text are the keys to press. */
export interface Lines {
  OPENING_SAFETY_DPDP: string; ITEM_ANYONE_MISSING: string; ITEM_ANYONE_WRONG: string; READBACK_CONFIRM: string;
  CONSENT_RECORD_RETAIN_ALERT: string; CLOSE_RECEIPT_AND_LEGAL_AID: string; LATER_GOODBYE: string;
  youSaid: string; missing: [string, string, string]; wrong: [string, string, string];
}

export const callScript: Record<"kn" | "en" | "ta" | "te" | "mr", Lines> = {
  kn: {
    OPENING_SAFETY_DPDP: "ನಮಸ್ಕಾರ. ಇದು ಲಿರಾ. ಕುಟುಂಬದ ಜಮೀನು ದಾಖಲೆಯ ಬಗ್ಗೆ ಕರೆ. ಇದು ಮಾಹಿತಿ ಮಾತ್ರ, ಕಾನೂನು ನೋಟಿಸ್ ಅಲ್ಲ. ನೀವು ಒತ್ತುವ ಉತ್ತರಗಳನ್ನು ಪ್ರಕರಣದಲ್ಲಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ. ಈಗ ಮಾತನಾಡುವುದು ಸುರಕ್ಷಿತವಾಗಿದ್ದರೆ 1 ಒತ್ತಿ. ನಂತರ ಕರೆ ಬೇಕಿದ್ದರೆ 9. ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಮಾತನಾಡಲು 0. ನಾವು ಹಣ, ಒಟಿಪಿ ಅಥವಾ ಆಧಾರ್ ಕೇಳುವುದಿಲ್ಲ. ಕರೆ ಬೇಡವೆಂದಾದರೆ 8 ಒತ್ತಿ. ಪಕ್ಕದಲ್ಲಿರುವವರು ಒತ್ತಡ ಹಾಕುತ್ತಿದ್ದರೆ ನಕ್ಷತ್ರ ಗುಂಡಿ ಒತ್ತಿ.",
    ITEM_ANYONE_MISSING: "ಹಕ್ಕುದಾರರಾಗಬೇಕಾದ ಯಾರಾದರೂ ಕುಟುಂಬದ ಪಟ್ಟಿಯಿಂದ ಬಿಟ್ಟುಹೋಗಿದ್ದಾರೆಯೇ? ಯಾರೂ ಇಲ್ಲದಿದ್ದರೆ 1. ಯಾರೋ ಬಿಟ್ಟುಹೋಗಿದ್ದರೆ 2. ಪಟ್ಟಿಗೆ ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ 3.",
    ITEM_ANYONE_WRONG: "ದಾಖಲೆಯಲ್ಲಿ ಏನಾದರೂ ತಪ್ಪಿದೆಯೇ? ತಪ್ಪಿಲ್ಲದಿದ್ದರೆ 1. ತಪ್ಪಿದ್ದರೆ 2. ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ 3.",
    READBACK_CONFIRM: "ಇದು ಸರಿಯಾಗಿದ್ದರೆ 1 ಒತ್ತಿ. ಮತ್ತೆ ಉತ್ತರಿಸಲು 2.",
    CONSENT_RECORD_RETAIN_ALERT: "ನಿಮ್ಮ ಉತ್ತರವನ್ನು ಉಳಿಸಿಕೊಂಡು, ದಾಖಲೆ ಬದಲಾದರೆ ನಿಮಗೆ ತಿಳಿಸಬಹುದೇ? ಹೌದಾದರೆ 1, ಬೇಡವಾದರೆ 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಉತ್ತರ ದಾಖಲಾಗಿದೆ. ಜಿಲ್ಲಾ ಕಾನೂನು ಸೇವಾ ಪ್ರಾಧಿಕಾರದಿಂದ ಉಚಿತ ಕಾನೂನು ನೆರವು ಸಿಗುತ್ತದೆ. ನಿಮ್ಮ ಉತ್ತರದಿಂದ ಯಾವ ಹಕ್ಕೂ ಹೋಗುವುದಿಲ್ಲ; ನೋಂದಾಯಿತ ಪತ್ರದಿಂದ ಮಾತ್ರ. ಹೆಣ್ಣುಮಕ್ಕಳಿಗೂ ಕುಟುಂಬದ ಜಮೀನಿನಲ್ಲಿ ಹಕ್ಕು ಇರಬಹುದು.",
    LATER_GOODBYE: "ಸರಿ. ಧನ್ಯವಾದಗಳು.",
    youSaid: "ನೀವು ಹೇಳಿದ್ದು:", missing: ["ಯಾರೂ ಬಿಟ್ಟುಹೋಗಿಲ್ಲ.", "ಯಾರೋ ಬಿಟ್ಟುಹೋಗಿದ್ದಾರೆ.", "ಪಟ್ಟಿಗೆ ಆಕ್ಷೇಪಣೆ ಇದೆ."], wrong: ["ತಪ್ಪಿಲ್ಲ.", "ತಪ್ಪಿದೆ.", "ಆಕ್ಷೇಪಣೆ ಇದೆ."],
  },
  en: {
    OPENING_SAFETY_DPDP: "This is LiRA, calling about a family land record. This is information, not a legal notice. The keys you press are saved in the case file. If it is safe to talk now, press 1. To be called later, press 9. To speak to a person, press 0. We never ask for money, OTP or Aadhaar. To refuse and block further calls, press 8. If someone beside you is pressing you, press star.",
    ITEM_ANYONE_MISSING: "Is anyone who should inherit missing from the family list? Press 1 if nobody is missing, 2 if someone is missing, 3 if you dispute the list.",
    ITEM_ANYONE_WRONG: "Is anything in the family details wrong? Press 1 if nothing is wrong, 2 if something is wrong, 3 if you dispute it.",
    READBACK_CONFIRM: "If this is right, press 1. To answer again, press 2.",
    CONSENT_RECORD_RETAIN_ALERT: "May we keep your answer and tell you if this record changes? Press 1 for yes, 2 for no.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "Thank you. Your answer is recorded. Free legal aid is available from the District Legal Services Authority. Your answer gives up no right; only a registered deed can. Daughters too may have a right in family land.",
    LATER_GOODBYE: "All right. Thank you.",
    youSaid: "You said:", missing: ["Nobody is missing.", "Someone is missing.", "You dispute the list."], wrong: ["Nothing is wrong.", "Something is wrong.", "You dispute the details."],
  },
  ta: {
    OPENING_SAFETY_DPDP: "வணக்கம். இது லிரா. குடும்ப நிலப் பதிவு குறித்த அழைப்பு. இது தகவல் மட்டுமே, சட்ட அறிவிப்பு அல்ல. நீங்கள் அழுத்தும் பதில்கள் வழக்குக் கோப்பில் பதிவாகும். இப்போது பேசுவது பாதுகாப்பானது என்றால் 1 அழுத்தவும். பிறகு அழைக்க 9. பணியாளருடன் பேச 0. நாங்கள் பணம், ஓடிபி அல்லது ஆதார் கேட்பதில்லை. அழைப்பு வேண்டாம் என்றால் 8. அருகில் உள்ளவர் அழுத்தம் கொடுத்தால் நட்சத்திர விசையை அழுத்தவும்.",
    ITEM_ANYONE_MISSING: "வாரிசாக வேண்டிய யாராவது குடும்பப் பட்டியலில் விடுபட்டுள்ளார்களா? யாரும் இல்லை என்றால் 1. யாரோ விடுபட்டிருந்தால் 2. பட்டியலுக்கு ஆட்சேபம் இருந்தால் 3.",
    ITEM_ANYONE_WRONG: "பதிவில் ஏதாவது தவறு உள்ளதா? தவறு இல்லை என்றால் 1. தவறு இருந்தால் 2. ஆட்சேபம் இருந்தால் 3.",
    READBACK_CONFIRM: "இது சரியாக இருந்தால் 1 அழுத்தவும். மீண்டும் பதிலளிக்க 2.",
    CONSENT_RECORD_RETAIN_ALERT: "உங்கள் பதிலை வைத்துக்கொண்டு, பதிவு மாறினால் உங்களுக்குத் தெரிவிக்கலாமா? ஆம் என்றால் 1, வேண்டாம் என்றால் 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "நன்றி. உங்கள் பதில் பதிவாகியுள்ளது. மாவட்ட சட்டப் பணிகள் ஆணையத்தில் இலவச சட்ட உதவி கிடைக்கும். உங்கள் பதிலால் எந்த உரிமையும் போகாது; பதிவு செய்த பத்திரம் மட்டுமே. மகள்களுக்கும் குடும்ப நிலத்தில் உரிமை இருக்கலாம்.",
    LATER_GOODBYE: "சரி. நன்றி.",
    youSaid: "நீங்கள் கூறியது:", missing: ["யாரும் விடுபடவில்லை.", "யாரோ விடுபட்டுள்ளார்கள்.", "பட்டியலுக்கு ஆட்சேபம் உள்ளது."], wrong: ["தவறு இல்லை.", "தவறு உள்ளது.", "ஆட்சேபம் உள்ளது."],
  },
  te: {
    OPENING_SAFETY_DPDP: "నమస్కారం. ఇది లిరా. కుటుంబ భూమి రికార్డు గురించి కాల్. ఇది సమాచారం మాత్రమే, చట్టపరమైన నోటీసు కాదు. మీరు నొక్కే సమాధానాలు కేసు ఫైలులో నమోదవుతాయి. ఇప్పుడు మాట్లాడటం సురక్షితమైతే 1 నొక్కండి. తర్వాత కాల్ కావాలంటే 9. సిబ్బందితో మాట్లాడటానికి 0. మేము డబ్బు, ఓటీపీ లేదా ఆధార్ అడగము. కాల్స్ వద్దనుకుంటే 8 నొక్కండి. పక్కన ఉన్నవారు ఒత్తిడి చేస్తుంటే స్టార్ నొక్కండి.",
    ITEM_ANYONE_MISSING: "వారసుడిగా ఉండవలసిన ఎవరైనా కుటుంబ జాబితాలో లేరా? ఎవరూ మిగలకపోతే 1. ఎవరైనా మిగిలిపోతే 2. జాబితాపై అభ్యంతరం ఉంటే 3.",
    ITEM_ANYONE_WRONG: "రికార్డులో ఏదైనా తప్పు ఉందా? తప్పు లేకపోతే 1. తప్పు ఉంటే 2. అభ్యంతరం ఉంటే 3.",
    READBACK_CONFIRM: "ఇది సరైనదైతే 1 నొక్కండి. మళ్లీ సమాధానం ఇవ్వడానికి 2.",
    CONSENT_RECORD_RETAIN_ALERT: "మీ సమాధానాన్ని ఉంచి, రికార్డు మారితే మీకు తెలియజేయవచ్చా? అవును అయితే 1, వద్దు అయితే 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "ధన్యవాదాలు. మీ సమాధానం నమోదైంది. జిల్లా న్యాయ సేవల ప్రాధికార సంస్థ నుండి ఉచిత న్యాయ సహాయం లభిస్తుంది. మీ సమాధానం వల్ల ఏ హక్కూ పోదు; రిజిస్టర్ చేసిన పత్రంతో మాత్రమే. కుమార్తెలకూ కుటుంబ భూమిలో హక్కు ఉండవచ్చు.",
    LATER_GOODBYE: "సరే. ధన్యవాదాలు.",
    youSaid: "మీరు చెప్పింది:", missing: ["ఎవరూ మిగిలిపోలేదు.", "ఎవరో మిగిలిపోయారు.", "జాబితాపై అభ్యంతరం ఉంది."], wrong: ["తప్పు లేదు.", "తప్పు ఉంది.", "అభ్యంతరం ఉంది."],
  },
  mr: {
    OPENING_SAFETY_DPDP: "नमस्कार. ही लिरा आहे. कुटुंबाच्या जमीन नोंदीबद्दल हा फोन आहे. ही फक्त माहिती आहे, कायदेशीर नोटीस नाही. तुम्ही दाबलेली उत्तरे प्रकरणाच्या फाईलमध्ये नोंदवली जातील. आत्ता बोलणे सुरक्षित असल्यास 1 दाबा. नंतर फोन हवा असल्यास 9. कर्मचाऱ्याशी बोलण्यासाठी 0. आम्ही पैसे, ओटीपी किंवा आधार विचारत नाही. फोन नको असल्यास 8 दाबा. शेजारी कोणी दबाव आणत असल्यास स्टार दाबा.",
    ITEM_ANYONE_MISSING: "वारस असायला हवी अशी कोणी व्यक्ती कुटुंबाच्या यादीतून राहिली आहे का? कोणी राहिले नसल्यास 1. कोणी राहिले असल्यास 2. यादीवर हरकत असल्यास 3.",
    ITEM_ANYONE_WRONG: "नोंदीत काही चूक आहे का? चूक नसल्यास 1. चूक असल्यास 2. हरकत असल्यास 3.",
    READBACK_CONFIRM: "हे बरोबर असल्यास 1 दाबा. पुन्हा उत्तर देण्यासाठी 2.",
    CONSENT_RECORD_RETAIN_ALERT: "तुमचे उत्तर जतन करून, नोंद बदलल्यास तुम्हाला कळवू का? होय असल्यास 1, नको असल्यास 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "धन्यवाद. तुमचे उत्तर नोंदवले आहे. जिल्हा विधी सेवा प्राधिकरणाकडून मोफत कायदेशीर मदत मिळते. तुमच्या उत्तराने कोणताही हक्क जात नाही; फक्त नोंदणीकृत दस्ताने जातो. मुलींनाही कुटुंबाच्या जमिनीत हक्क असू शकतो.",
    LATER_GOODBYE: "ठीक आहे. धन्यवाद.",
    youSaid: "तुम्ही सांगितले:", missing: ["कोणीही राहिलेले नाही.", "कोणीतरी राहिले आहे.", "यादीवर हरकत आहे."], wrong: ["चूक नाही.", "चूक आहे.", "हरकत आहे."],
  },
};
export type CallLanguage = keyof typeof callScript;
export const callLanguage = (value: string | undefined) => value && value in callScript ? value as CallLanguage : undefined;
/** Every separate clip a call in one language can need. */
export const clips = (lines: Lines) => Object.values(lines).flat() as string[];
