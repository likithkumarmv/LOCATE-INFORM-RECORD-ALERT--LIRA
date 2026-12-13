/** What the call says, per language. Keypad answers only; numbers in the text are the keys to press. */
export interface Lines {
  OPENING_SAFETY_DPDP: string; ITEM_ANYONE_MISSING: string; ITEM_ANYONE_WRONG: string; READBACK_CONFIRM: string;
  CHECK_PRESS_2: string; CHECK_PRESS_3: string; CHECK_PRESS_4: string; CHECK_PRESS_5: string; CHECK_PRESS_6: string; CHECK_PRESS_7: string;
  NOT_CONFIRMED_GOODBYE: string; CHANGE_PRESS_3: string; OBJECTION_NOT_FILED: string;
  CONSENT_RECORD_RETAIN_ALERT: string; CLOSE_RECEIPT_AND_LEGAL_AID: string; LATER_GOODBYE: string;
  youSaid: string; missing: [string, string, string]; wrong: [string, string, string];
}

/** The same question once for each key it can name, so the recordings can be made ahead of the call. */
const checks = (say: (key: number) => string) => ({ CHECK_PRESS_2: say(2), CHECK_PRESS_3: say(3), CHECK_PRESS_4: say(4), CHECK_PRESS_5: say(5), CHECK_PRESS_6: say(6), CHECK_PRESS_7: say(7) });

export interface FamilyCounts { sons: number; daughters: number; spouses: number; others: number }
const familyWords: Record<"kn" | "en" | "ta" | "te" | "mr", [string, string, string, string, string]> = {
  kn: ["ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಇರುವವರು:", "ಗಂಡು ಮಕ್ಕಳು", "ಹೆಣ್ಣು ಮಕ್ಕಳು", "ಗಂಡ ಅಥವಾ ಹೆಂಡತಿ", "ಇತರ ಸಂಬಂಧಿಕರು"],
  en: ["Our list has:", "sons", "daughters", "husband or wife", "other relatives"],
  ta: ["எங்கள் பட்டியலில் உள்ளவர்கள்:", "மகன்கள்", "மகள்கள்", "கணவர் அல்லது மனைவி", "பிற உறவினர்கள்"],
  te: ["మా జాబితాలో ఉన్నవారు:", "కుమారులు", "కుమార్తెలు", "భర్త లేదా భార్య", "ఇతర బంధువులు"],
  mr: ["आमच्या यादीत आहेत:", "मुलगे", "मुली", "पती किंवा पत्नी", "इतर नातेवाईक"],
};
/** Numbers only, never names: whoever holds the phone learns nothing about who the others are. */
export function familyLine(language: keyof typeof familyWords, counts: FamilyCounts) {
  const [intro, ...words] = familyWords[language];
  return intro + " " + [counts.sons, counts.daughters, counts.spouses, counts.others].map((count, i) => words[i] + " " + count).join(", ") + ".";
}

export const callScript: Record<"kn" | "en" | "ta" | "te" | "mr", Lines> = {
  kn: {
    OPENING_SAFETY_DPDP: "ನಮಸ್ಕಾರ. ನಾವು ಲಿರಾ. ಇದು ಖಾಸಗಿ ಸೇವೆ, ಸರ್ಕಾರಿ ನೋಟಿಸ್ ಅಲ್ಲ. ಕುಟುಂಬದ ಜಮೀನಿನ ಬಗ್ಗೆ ಕರೆ. ನಿಮಗೂ ಅದರಲ್ಲಿ ಪಾಲು ಇರಬಹುದು. ಉತ್ತರಿಸಿದರೆ ನಿಮ್ಮ ಯಾವ ಹಕ್ಕೂ ಹೋಗುವುದಿಲ್ಲ. ಹಣ, ಒಟಿಪಿ, ಆಧಾರ್ ಕೇಳುವುದಿಲ್ಲ. ಗುಟ್ಟಾಗಿ ಸಹಾಯ ಬೇಕಿದ್ದರೆ ನಕ್ಷತ್ರ ಗುಂಡಿ ಒತ್ತಿ. ನಿಮ್ಮ ಉತ್ತರ ಕಡತದಲ್ಲಿ ದಾಖಲಾಗುತ್ತದೆ. ಈಗ ಮಾತನಾಡಲು 1. ನಂತರ ಕರೆಗೆ 9. ಸಿಬ್ಬಂದಿಗೆ 0. ಕರೆ ಬೇಡವೆಂದರೆ 8.",
    ITEM_ANYONE_MISSING: "ಹಕ್ಕುದಾರರಾಗಬೇಕಾದ ಯಾರಾದರೂ ಕುಟುಂಬದ ಪಟ್ಟಿಯಿಂದ ಬಿಟ್ಟುಹೋಗಿದ್ದಾರೆಯೇ? ಯಾರೂ ಇಲ್ಲದಿದ್ದರೆ 1. ಯಾರೋ ಬಿಟ್ಟುಹೋಗಿದ್ದರೆ 2. ಪಟ್ಟಿಗೆ ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ 3.",
    ITEM_ANYONE_WRONG: "ದಾಖಲೆಯಲ್ಲಿ ಏನಾದರೂ ತಪ್ಪಿದೆಯೇ? ತಪ್ಪಿಲ್ಲದಿದ್ದರೆ 1. ತಪ್ಪಿದ್ದರೆ 2. ಆಕ್ಷೇಪಣೆ ಇದ್ದರೆ 3.",
    READBACK_CONFIRM: "ಇದು ಸರಿಯಾಗಿದ್ದರೆ 1 ಒತ್ತಿ. ಮತ್ತೆ ಉತ್ತರಿಸಲು 2.",
    ...checks(k => "ಕೊನೆಯ ಪರಿಶೀಲನೆ: ಯಾರೂ ಬಿಟ್ಟುಹೋಗಿಲ್ಲ, ಏನೂ ತಪ್ಪಿಲ್ಲ ಎಂದು ನೀವು ಹೇಳುತ್ತಿದ್ದೀರಿ. ಅದೇ ನಿಮ್ಮ ಅರ್ಥವಾದರೆ " + k + " ಒತ್ತಿ. ಖಚಿತವಿಲ್ಲದಿದ್ದರೆ ಬೇರೆ ಯಾವುದೇ ಗುಂಡಿ ಒತ್ತಿ."),
    CHANGE_PRESS_3: "ಇದನ್ನು ಹಿಂಪಡೆಯಲು ಅಥವಾ ಆಕ್ಷೇಪಿಸಲು 3 ಒತ್ತಿ. ಕಾರಣ ಹೇಳಬೇಕಿಲ್ಲ.",
    NOT_CONFIRMED_GOODBYE: "ಸರಿ. ನಾವು ಇದನ್ನು ಒಪ್ಪಿಗೆ ಎಂದು ದಾಖಲಿಸಿಲ್ಲ. ಒಬ್ಬರು ನಿಮ್ಮನ್ನು ಭೇಟಿಯಾಗಿ ವಿವರಿಸುತ್ತಾರೆ.",
    CONSENT_RECORD_RETAIN_ALERT: "ನಿಮ್ಮ ಉತ್ತರ ಉಳಿಸಲಾಗಿದೆ. ದಾಖಲೆ ಬದಲಾದರೆ ನಿಮಗೆ ತಿಳಿಸಬಹುದೇ? ಹೌದಾದರೆ 1, ಬೇಡವಾದರೆ 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ಉತ್ತರ ದಾಖಲಾಗಿದೆ. ಈ ಕರೆಯಿಂದ ನಿಮ್ಮ ಯಾವ ಹಕ್ಕೂ ಹೋಗುವುದಿಲ್ಲ. ಆದರೆ ಕಾಲಮಿತಿ ಇರುತ್ತದೆ. ಉಚಿತ ಕಾನೂನು ನೆರವು: 15100. ಹೆಣ್ಣುಮಕ್ಕಳಿಗೂ ಜಮೀನಿನಲ್ಲಿ ಹಕ್ಕು ಇರಬಹುದು. ಉತ್ತರ ಬದಲಿಸಲು ನಮ್ಮ ಕಚೇರಿಗೆ ಬನ್ನಿ.",
    OBJECTION_NOT_FILED: "ನಿಮ್ಮ ಆಕ್ಷೇಪಣೆ ನಮ್ಮಲ್ಲಿ ದಾಖಲಾಗಿದೆ. ಅದನ್ನು ಸರ್ಕಾರಕ್ಕೆ ಸಲ್ಲಿಸಿಲ್ಲ. ಸಲ್ಲಿಸಲು, ನೋಟಿಸ್ ಅವಧಿ ಮುಗಿಯುವ ಮೊದಲು ತಹಸೀಲ್ದಾರ್ ಕಚೇರಿಯಲ್ಲಿ ಲಿಖಿತ ಆಕ್ಷೇಪಣೆ ಕೊಡಿ. ಉಚಿತ ಕಾನೂನು ನೆರವು: 15100.",
    LATER_GOODBYE: "ಸರಿ. ಧನ್ಯವಾದಗಳು.",
    youSaid: "ನೀವು ಹೇಳಿದ್ದು:", missing: ["ಯಾರೂ ಬಿಟ್ಟುಹೋಗಿಲ್ಲ.", "ಯಾರೋ ಬಿಟ್ಟುಹೋಗಿದ್ದಾರೆ.", "ಪಟ್ಟಿಗೆ ಆಕ್ಷೇಪಣೆ ಇದೆ."], wrong: ["ತಪ್ಪಿಲ್ಲ.", "ತಪ್ಪಿದೆ.", "ಆಕ್ಷೇಪಣೆ ಇದೆ."],
  },
  en: {
    OPENING_SAFETY_DPDP: "Hello, this is LiRA, a private service, not a government notice. We are calling about family land. You may have a share in it. Answering gives up no right. We never ask for money, OTP or Aadhaar. For private help, press star. Your answers are saved in the case file. If you can talk now, press 1. To be called later, 9. To speak to a person, 0. To stop these calls, 8.",
    ITEM_ANYONE_MISSING: "Is anyone who should inherit missing from the family list? Press 1 if nobody is missing, 2 if someone is missing, 3 if you dispute the list.",
    ITEM_ANYONE_WRONG: "Is anything in the family details wrong? Press 1 if nothing is wrong, 2 if something is wrong, 3 if you dispute it.",
    READBACK_CONFIRM: "If this is right, press 1. To answer again, press 2.",
    ...checks(k => "One last check. You are saying nobody is left out and nothing is wrong. If that is what you mean, press " + k + ". If you are not sure, press any other key."),
    CHANGE_PRESS_3: "To take this back, or to object, press 3. You need not give a reason.",
    NOT_CONFIRMED_GOODBYE: "All right. We have not recorded this as a yes. Someone will meet you and explain.",
    CONSENT_RECORD_RETAIN_ALERT: "Your answer is saved. May we also tell you if this record changes? Press 1 for yes, 2 for no.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "Thank you. Your answer is recorded. This call gives up no right, but deadlines still apply. Free legal aid: 15100. Daughters too may have a right in family land. To change your answer, come to our desk.",
    OBJECTION_NOT_FILED: "Your objection is recorded with us. It is NOT filed with the government. To file it, give a written objection at the Tahsildar office before the notice period ends. Free legal aid: 15100.",
    LATER_GOODBYE: "All right. Thank you.",
    youSaid: "You said:", missing: ["Nobody is missing.", "Someone is missing.", "You dispute the list."], wrong: ["Nothing is wrong.", "Something is wrong.", "You dispute the details."],
  },
  ta: {
    OPENING_SAFETY_DPDP: "வணக்கம். நாங்கள் லிரா, ஒரு தனியார் சேவை; அரசு அறிவிப்பு அல்ல. குடும்ப நிலம் பற்றி அழைக்கிறோம். அதில் உங்களுக்கும் பங்கு இருக்கலாம். பதில் சொல்வதால் எந்த உரிமையும் போகாது. பணம், ஓடிபி, ஆதார் கேட்கமாட்டோம். தனிப்பட்ட உதவிக்கு நட்சத்திர விசையை அழுத்தவும். உங்கள் பதில்கள் கோப்பில் பதிவாகும். இப்போது பேச 1. பிறகு அழைக்க 9. பணியாளருடன் பேச 0. அழைப்பு வேண்டாம் என்றால் 8.",
    ITEM_ANYONE_MISSING: "வாரிசாக வேண்டிய யாராவது குடும்பப் பட்டியலில் விடுபட்டுள்ளார்களா? யாரும் இல்லை என்றால் 1. யாரோ விடுபட்டிருந்தால் 2. பட்டியலுக்கு ஆட்சேபம் இருந்தால் 3.",
    ITEM_ANYONE_WRONG: "பதிவில் ஏதாவது தவறு உள்ளதா? தவறு இல்லை என்றால் 1. தவறு இருந்தால் 2. ஆட்சேபம் இருந்தால் 3.",
    READBACK_CONFIRM: "இது சரியாக இருந்தால் 1 அழுத்தவும். மீண்டும் பதிலளிக்க 2.",
    ...checks(k => "கடைசி சரிபார்ப்பு: யாரும் விடுபடவில்லை, எதுவும் தவறில்லை என்று சொல்கிறீர்கள். அதுவே உங்கள் கருத்து என்றால் " + k + " அழுத்தவும். உறுதியில்லை என்றால் வேறு ஏதேனும் விசையை அழுத்தவும்."),
    CHANGE_PRESS_3: "இதைத் திரும்பப் பெற அல்லது ஆட்சேபிக்க 3 அழுத்தவும். காரணம் சொல்ல வேண்டியதில்லை.",
    NOT_CONFIRMED_GOODBYE: "சரி. இதை நாங்கள் ஒப்புதலாகப் பதிவு செய்யவில்லை. ஒருவர் உங்களைச் சந்தித்து விளக்குவார்.",
    CONSENT_RECORD_RETAIN_ALERT: "உங்கள் பதில் சேமிக்கப்பட்டது. பதிவு மாறினால் உங்களுக்குத் தெரிவிக்கலாமா? ஆம் என்றால் 1, இல்லை என்றால் 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "நன்றி. உங்கள் பதில் பதிவானது. இந்த அழைப்பால் எந்த உரிமையும் போகாது, ஆனால் காலக்கெடு உண்டு. இலவச சட்ட உதவி: 15100. மகள்களுக்கும் குடும்ப நிலத்தில் உரிமை இருக்கலாம். பதிலை மாற்ற எங்கள் அலுவலகத்திற்கு வாருங்கள்.",
    OBJECTION_NOT_FILED: "உங்கள் ஆட்சேபம் எங்களிடம் பதிவாகியுள்ளது. அது அரசிடம் தாக்கல் செய்யப்படவில்லை. தாக்கல் செய்ய, அறிவிப்புக் காலம் முடிவதற்கு முன் வட்டாட்சியர் அலுவலகத்தில் எழுத்துப்பூர்வ ஆட்சேபம் கொடுக்கவும். இலவச சட்ட உதவி: 15100.",
    LATER_GOODBYE: "சரி. நன்றி.",
    youSaid: "நீங்கள் கூறியது:", missing: ["யாரும் விடுபடவில்லை.", "யாரோ விடுபட்டுள்ளார்கள்.", "பட்டியலுக்கு ஆட்சேபம் உள்ளது."], wrong: ["தவறு இல்லை.", "தவறு உள்ளது.", "ஆட்சேபம் உள்ளது."],
  },
  te: {
    OPENING_SAFETY_DPDP: "నమస్కారం. మేము లిరా, ఒక ప్రైవేటు సేవ; ప్రభుత్వ నోటీసు కాదు. కుటుంబ భూమి గురించి కాల్ చేస్తున్నాం. అందులో మీకూ వాటా ఉండవచ్చు. సమాధానం ఇస్తే ఏ హక్కూ పోదు. డబ్బు, ఓటిపి, ఆధార్ అడగము. రహస్య సహాయం కోసం నక్షత్రం కీ నొక్కండి. మీ సమాధానాలు ఫైలులో నమోదవుతాయి. ఇప్పుడు మాట్లాడటానికి 1. తర్వాత కాల్ కోసం 9. సిబ్బందికి 0. కాల్స్ వద్దంటే 8.",
    ITEM_ANYONE_MISSING: "వారసుడిగా ఉండవలసిన ఎవరైనా కుటుంబ జాబితాలో లేరా? ఎవరూ మిగలకపోతే 1. ఎవరైనా మిగిలిపోతే 2. జాబితాపై అభ్యంతరం ఉంటే 3.",
    ITEM_ANYONE_WRONG: "రికార్డులో ఏదైనా తప్పు ఉందా? తప్పు లేకపోతే 1. తప్పు ఉంటే 2. అభ్యంతరం ఉంటే 3.",
    READBACK_CONFIRM: "ఇది సరైనదైతే 1 నొక్కండి. మళ్లీ సమాధానం ఇవ్వడానికి 2.",
    ...checks(k => "చివరి నిర్ధారణ: ఎవరూ మినహాయించబడలేదు, ఏదీ తప్పు లేదు అని మీరు చెబుతున్నారు. అదే మీ ఉద్దేశం అయితే " + k + " నొక్కండి. ఖచ్చితంగా తెలియకపోతే వేరే ఏదైనా కీ నొక్కండి."),
    CHANGE_PRESS_3: "దీన్ని వెనక్కి తీసుకోవడానికి లేదా అభ్యంతరం చెప్పడానికి 3 నొక్కండి. కారణం చెప్పనవసరం లేదు.",
    NOT_CONFIRMED_GOODBYE: "సరే. దీన్ని మేము అంగీకారంగా నమోదు చేయలేదు. ఒకరు మిమ్మల్ని కలిసి వివరిస్తారు.",
    CONSENT_RECORD_RETAIN_ALERT: "మీ సమాధానం భద్రపరచబడింది. రికార్డు మారితే మీకు తెలియజేయవచ్చా? అవునంటే 1, కాదంటే 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "ధన్యవాదాలు. మీ సమాధానం నమోదైంది. ఈ కాల్ వల్ల ఏ హక్కూ పోదు, కానీ గడువులు ఉంటాయి. ఉచిత న్యాయ సహాయం: 15100. కుమార్తెలకు కూడా కుటుంబ భూమిలో హక్కు ఉండవచ్చు. సమాధానం మార్చడానికి మా కార్యాలయానికి రండి.",
    OBJECTION_NOT_FILED: "మీ అభ్యంతరం మా వద్ద నమోదైంది. అది ప్రభుత్వానికి దాఖలు కాలేదు. దాఖలు చేయడానికి, నోటీసు గడువు ముగిసేలోపు తహసీల్దార్ కార్యాలయంలో లిఖితపూర్వక అభ్యంతరం ఇవ్వండి. ఉచిత న్యాయ సహాయం: 15100.",
    LATER_GOODBYE: "సరే. ధన్యవాదాలు.",
    youSaid: "మీరు చెప్పింది:", missing: ["ఎవరూ మిగిలిపోలేదు.", "ఎవరో మిగిలిపోయారు.", "జాబితాపై అభ్యంతరం ఉంది."], wrong: ["తప్పు లేదు.", "తప్పు ఉంది.", "అభ్యంతరం ఉంది."],
  },
  mr: {
    OPENING_SAFETY_DPDP: "नमस्कार. आम्ही लिरा, एक खाजगी सेवा; ही सरकारी नोटीस नाही. कुटुंबाच्या जमिनीबद्दल कॉल आहे. त्यात तुमचाही हिस्सा असू शकतो. उत्तर दिल्याने कोणताही हक्क जात नाही. आम्ही पैसे, ओटीपी किंवा आधार मागत नाही. गुप्त मदतीसाठी स्टार दाबा. तुमची उत्तरे फाइलमध्ये नोंदवली जातात. आता बोलण्यासाठी 1. नंतर कॉलसाठी 9. कर्मचाऱ्याशी बोलण्यासाठी 0. कॉल नको असल्यास 8.",
    ITEM_ANYONE_MISSING: "वारस असायला हवी अशी कोणी व्यक्ती कुटुंबाच्या यादीतून राहिली आहे का? कोणी राहिले नसल्यास 1. कोणी राहिले असल्यास 2. यादीवर हरकत असल्यास 3.",
    ITEM_ANYONE_WRONG: "नोंदीत काही चूक आहे का? चूक नसल्यास 1. चूक असल्यास 2. हरकत असल्यास 3.",
    READBACK_CONFIRM: "हे बरोबर असल्यास 1 दाबा. पुन्हा उत्तर देण्यासाठी 2.",
    ...checks(k => "शेवटची खात्री: कोणीही वगळलेले नाही आणि काहीही चुकीचे नाही असे तुम्ही सांगत आहात. तुमचा हाच अर्थ असेल तर " + k + " दाबा. खात्री नसेल तर दुसरी कोणतीही की दाबा."),
    CHANGE_PRESS_3: "हे मागे घेण्यासाठी किंवा हरकत घेण्यासाठी 3 दाबा. कारण सांगण्याची गरज नाही.",
    NOT_CONFIRMED_GOODBYE: "ठीक आहे. आम्ही ही संमती म्हणून नोंदवलेली नाही. कोणीतरी तुम्हाला भेटून समजावेल.",
    CONSENT_RECORD_RETAIN_ALERT: "तुमचे उत्तर जतन केले आहे. नोंद बदलल्यास तुम्हाला कळवू का? होय असल्यास 1, नाही असल्यास 2.",
    CLOSE_RECEIPT_AND_LEGAL_AID: "धन्यवाद. तुमचे उत्तर नोंदवले आहे. या कॉलने कोणताही हक्क जात नाही, पण मुदत लागू असते. मोफत कायदेशीर मदत: 15100. मुलींनाही कुटुंबाच्या जमिनीत हक्क असू शकतो. उत्तर बदलण्यासाठी आमच्या कार्यालयात या.",
    OBJECTION_NOT_FILED: "तुमची हरकत आमच्याकडे नोंदवली आहे. ती सरकारकडे दाखल झालेली नाही. दाखल करण्यासाठी, नोटीस मुदत संपण्यापूर्वी तहसीलदार कार्यालयात लेखी हरकत द्या. मोफत कायदेशीर मदत: 15100.",
    LATER_GOODBYE: "ठीक आहे. धन्यवाद.",
    youSaid: "तुम्ही सांगितले:", missing: ["कोणीही राहिलेले नाही.", "कोणीतरी राहिले आहे.", "यादीवर हरकत आहे."], wrong: ["चूक नाही.", "चूक आहे.", "हरकत आहे."],
  },
};
export type CallLanguage = keyof typeof callScript;
export const callLanguage = (value: string | undefined) => value && value in callScript ? value as CallLanguage : undefined;
/** Every separate clip a call in one language can need. */
export const clips = (lines: Lines) => Object.values(lines).flat() as string[];
