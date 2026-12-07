import type { ExplanationInput, ExplanationOutput, Language } from "@plainly/shared";

const DISCLAIMERS: Record<Language, string> = {
  en: "Informational only. Not a medical diagnosis or a substitute for a doctor.",
  hi: "केवल जानकारी के लिए। यह चिकित्सीय निदान नहीं है और डॉक्टर का विकल्प नहीं है।",
  mr: "केवळ माहितीसाठी. हे वैद्यकीय निदान नाही आणि डॉक्टरांचा पर्याय नाही.",
};

const QUESTIONS: Record<Language, string[]> = {
  en: [
    "What do these numbers mean for my overall health?",
    "When should I repeat these tests?",
    "What food or daily routine steps would you suggest for me?",
  ],
  hi: [
    "ये मान मेरे समग्र स्वास्थ्य के लिए क्या दर्शाते हैं?",
    "मुझे ये जांचें दोबारा कब करवानी चाहिए?",
    "मेरे लिए कौन से खान-पान या दिनचर्या के बदलाव सही रहेंगे?",
  ],
  mr: [
    "ही मूल्ये माझ्या एकूण आरोग्याबद्दल काय दर्शवतात?",
    "मी या चाचण्या पुन्हा कधी कराव्यात?",
    "माझ्यासाठी आहार किंवा दैनंदिन सवयींमध्ये कोणते बदल योग्य ठरतील?",
  ],
};

function testDisplayName(testCode: string, lang: Language): string {
  const names: Record<string, Record<Language, string>> = {
    FASTING_GLUCOSE: { en: "Fasting blood sugar", hi: "फास्टिंग ब्लड शुगर", mr: "उपाशीपोटी रक्तातील साखर" },
    POSTPRANDIAL_GLUCOSE: { en: "Post-meal blood sugar", hi: "खाने के बाद शुगर", mr: "जेवणानंतरची साखर" },
    RANDOM_GLUCOSE: { en: "Random blood sugar", hi: "रैंडम ब्लड शुगर", mr: "रँडम साखर" },
    HBA1C: { en: "HbA1c (3-month sugar average)", hi: "HbA1c (3 महीने का औसत शुगर)", mr: "HbA1c (3 महिन्यांची सरासरी साखर)" },
    BP_SYSTOLIC: { en: "Top blood pressure (systolic)", hi: "ऊपरी ब्लड प्रेशर (सिस्टोलिक)", mr: "वरचा रक्तदाब (सिस्टोलिक)" },
    BP_DIASTOLIC: { en: "Bottom blood pressure (diastolic)", hi: "निचला ब्लड प्रेशर (डायस्टोलिक)", mr: "खालचा रक्तदाब (डायस्टोलिक)" },
    HEMOGLOBIN: { en: "Hemoglobin", hi: "हीमोग्लोबिन", mr: "हिमोग्लोबिन" },
    WBC_COUNT: { en: "WBC (White Blood Cell) Count", hi: "WBC (श्वेत रक्त कोशिका) गिनती", mr: "WBC (पांढऱ्या रक्तपेशी) संख्या" },
    PLATELET_COUNT: { en: "Platelet Count", hi: "प्लेटलेट गिनती", mr: "प्लेटलेट संख्या" },
    RBC_COUNT: { en: "RBC (Red Blood Cell) Count", hi: "RBC (लाल रक्त कोशिका) गिनती", mr: "RBC (लाल रक्तपेशी) संख्या" },
    HEMATOCRIT: { en: "Hematocrit (PCV)", hi: "हेमेटोक्रिट (PCV)", mr: "हिमॅटोक्रिट (PCV)" },
    MCV: { en: "MCV (Red Cell Size)", hi: "MCV (लाल कोशिका का आकार)", mr: "MCV (लाल पेशींचा आकार)" },
  };
  return names[testCode]?.[lang] ?? testCode;
}

function bandMeaning(band: string, lang: Language): { meaning: string; todo: string } {
  const table: Record<string, Record<Language, { meaning: string; todo: string }>> = {
    NORMAL: {
      en: {
        meaning: "This reading is in the usual healthy range.",
        todo: "Keep up your healthy habits and share this at your routine doctor visit.",
      },
      hi: {
        meaning: "यह मान सामान्य स्वस्थ सीमा के भीतर है।",
        todo: "अपनी अच्छी आदतें जारी रखें और नियमित जांच पर डॉक्टर को दिखाएं।",
      },
      mr: {
        meaning: "हे मूल्य सामान्य निरोगी मर्यादेत आहे.",
        todo: "तुमच्या चांगल्या सवयी सुरू ठेवा आणि नियमित तपासणीवेळी डॉक्टरांना दाखवा.",
      },
    },
    WATCH: {
      en: {
        meaning: "This reading is slightly outside the usual range and worth watching.",
        todo: "Please schedule a visit with a doctor to discuss lifestyle steps and follow-up.",
      },
      hi: {
        meaning: "यह मान सामान्य सीमा से थोड़ा बाहर है और ध्यान देने योग्य है।",
        todo: "कृपया डॉक्टर से मिलकर जीवनशैली और अगली जांच के बारे में बात करें।",
      },
      mr: {
        meaning: "हे मूल्य नेहमीच्या मर्यादेपेक्षा थोडे वेगळे आहे आणि लक्ष देण्यासारखे आहे.",
        todo: "कृपया डॉक्टरांची भेट घेऊन पुढील तपासणी आणि सल्ल्याबद्दल चर्चा करा.",
      },
    },
    SEE_DOCTOR: {
      en: {
        meaning: "This reading is in a range where doctors recommend prompt medical review.",
        todo: "Please see a doctor soon to review this result and plan next steps.",
      },
      hi: {
        meaning: "यह मान उस सीमा में है जहां डॉक्टर जल्द जांच की सलाह देते हैं।",
        todo: "कृपया इस रिपोर्ट की समीक्षा के लिए जल्द ही डॉक्टर से मिलें।",
      },
      mr: {
        meaning: "हे मूल्य अशा मर्यादेत आहे जिथे डॉक्टर लवकर तपासणीचा सल्ला देतात.",
        todo: "कृपया हा अहवाल दाखवण्यासाठी लवकरच डॉक्टरांना भेटा.",
      },
    },
    URGENT: {
      en: {
        meaning: "This reading is in an urgent range that needs immediate medical care.",
        todo: "Please seek urgent medical attention or call 108 / 112 right away.",
      },
      hi: {
        meaning: "यह मान आपातकालीन सीमा में है जिसके लिए तुरंत डॉक्टरी देखभाल जरूरी है।",
        todo: "कृपया तुरंत नजदीकी अस्पताल जाएं या 108 / 112 पर कॉल करें।",
      },
      mr: {
        meaning: "हे मूल्य तातडीच्या मर्यादेत आहे, यासाठी त्वरित वैद्यकीय मदत आवश्यक आहे.",
        todo: "कृपया त्वरित डॉक्टरांची मदत घ्या किंवा 108 / 112 वर कॉल करा.",
      },
    },
  };

  return (
    table[band]?.[lang] ??
    table.WATCH![lang]
  );
}

/**
 * Fixed pre-written urgent message. Used when overallBand === "URGENT",
 * bypassing the LLM completely.
 */
export function buildUrgentExplanation(input: ExplanationInput): ExplanationOutput {
  const lang = input.language;
  const summaryByLang: Record<Language, string> = {
    en: "One or more of your readings is in an urgent range. Please seek medical care from a doctor or nearby hospital right away, or call 108 or 112.",
    hi: "आपकी एक या अधिक रीडिंग आपातकालीन सीमा में है। कृपया तुरंत डॉक्टर या नजदीकी अस्पताल से संपर्क करें, या 108 या 112 पर कॉल करें।",
    mr: "तुमची एक किंवा अधिक मूल्ये तातडीच्या मर्यादेत आहेत. कृपया त्वरित डॉक्टर किंवा जवळच्या रुग्णालयात जा, किंवा 108 किंवा 112 वर कॉल करा.",
  };

  return {
    summary: summaryByLang[lang],
    perTest: input.tests.map((t) => {
      const info = bandMeaning(t.band === "UNSUPPORTED" ? "WATCH" : t.band, lang);
      return {
        testCode: t.testCode,
        plainMeaning: `${testDisplayName(t.testCode, lang)}: ${t.value} ${t.unit}. ${info.meaning}`,
        whatToDo: info.todo,
      };
    }),
    questionsForDoctor: QUESTIONS[lang],
    disclaimer: DISCLAIMERS[lang],
  };
}

/**
 * Deterministic fallback explanation used when LLM fails or validation fails twice.
 */
export function buildFallbackExplanation(input: ExplanationInput): ExplanationOutput {
  if (input.overallBand === "URGENT") {
    return buildUrgentExplanation(input);
  }

  const lang = input.language;
  const worstGuidance = bandMeaning(
    input.overallBand === "UNSUPPORTED" ? "WATCH" : input.overallBand,
    lang,
  );

  const summaryPrefix: Record<Language, string> = {
    en: "Here is a plain-language summary of your verified test results.",
    hi: "यहाँ आपके सत्यापित जांच परिणामों का सरल भाषा में सारांश है।",
    mr: "येथे तुमच्या तपासलेल्या चाचणी निकालांचा सोप्या भाषेतील सारांश आहे.",
  };

  return {
    summary: `${summaryPrefix[lang]} ${worstGuidance.todo}`,
    perTest: input.tests.map((t) => {
      const info = bandMeaning(t.band === "UNSUPPORTED" ? "WATCH" : t.band, lang);
      return {
        testCode: t.testCode,
        plainMeaning: `${testDisplayName(t.testCode, lang)}: ${t.value} ${t.unit}. ${info.meaning}`,
        whatToDo: info.todo,
      };
    }),
    questionsForDoctor: QUESTIONS[lang],
    disclaimer: DISCLAIMERS[lang],
  };
}
