import { z } from "zod";
import type { Language } from "@plainly/shared";
import denylist from "../config/denylist.json" with { type: "json" };

export const SymptomComposerOutputSchema = z.object({
  summary: z.string().min(1),
  remedies: z.array(
    z.object({
      slug: z.string().min(1),
      text: z.string().min(1),
    }),
  ),
  seeDoctorIf: z.array(z.string().min(1)).min(2).max(5),
  disclaimer: z.string().min(1),
});
export type SymptomComposerOutput = z.infer<typeof SymptomComposerOutputSchema>;

export interface SymptomComposerInput {
  language: Language;
  urgency: "LOW" | "MODERATE";
  approvedItems: Array<{ slug: string; text: string }>;
}

export interface SymptomComposerAdapter {
  readonly providerName: string;
  readonly modelVersion: string;
  composeJson(input: SymptomComposerInput): Promise<string>;
}

const DISCLAIMERS: Record<Language, string> = {
  en: "Informational only. Not a medical diagnosis or a substitute for a doctor.",
  hi: "केवल जानकारी के लिए। यह चिकित्सीय निदान नहीं है और डॉक्टर का विकल्प नहीं है।",
  mr: "केवळ माहितीसाठी. हे वैद्यकीय निदान नाही आणि डॉक्टरांचा पर्याय नाही.",
};

const SEE_DOCTOR_IF_DEFAULTS: Record<Language, string[]> = {
  en: [
    "Your symptoms are not better in 3 days.",
    "Your symptoms get worse or keep coming back.",
    "You develop a new fever, chest pain, severe dizziness, or trouble breathing (call 112).",
  ],
  hi: [
    "आपके लक्षण 3 दिनों में बेहतर न हों।",
    "आपके लक्षण बढ़ जाएं या बार-बार लौट आएं।",
    "नया बुखार, सीने में दर्द, तेज चक्कर या सांस लेने में दिक्कत हो (तुरंत 112 पर कॉल करें)।",
  ],
  mr: [
    "तुमची लक्षणे 3 दिवसांत बरी न झाल्यास.",
    "लक्षणे वाढल्यास किंवा पुन्हा पुन्हा येत राहिल्यास.",
    "नवीन ताप, छातीत दुखणे, तीव्र चक्कर किंवा धाप लागल्यास (त्वरित 112 वर कॉल करा).",
  ],
};

export function buildModerateGuidance(language: Language): SymptomComposerOutput {
  const summaryByLang: Record<Language, string> = {
    en: "Based on your answers, these symptoms should be checked by a doctor soon. Self-care suggestions are not shown for moderate symptoms.",
    hi: "आपके उत्तरों के आधार पर, इन लक्षणों की जांच जल्द ही डॉक्टर से करवानी चाहिए। मध्यम लक्षणों के लिए घरेलू सुझाव नहीं दिखाए जाते हैं।",
    mr: "तुमच्या उत्तरांवरून, या लक्षणांसाठी लवकरच डॉक्टरांची तपासणी आवश्यक आहे. मध्यम लक्षणांसाठी घरगुती उपाय दाखवले जात नाहीत.",
  };

  return {
    summary: summaryByLang[language],
    remedies: [],
    seeDoctorIf: SEE_DOCTOR_IF_DEFAULTS[language],
    disclaimer: DISCLAIMERS[language],
  };
}

export function buildSymptomFallback(input: SymptomComposerInput): SymptomComposerOutput {
  if (input.urgency === "MODERATE") {
    return buildModerateGuidance(input.language);
  }

  const summaryByLang: Record<Language, string> = {
    en: "Your symptoms appear mild right now. Here are safe, reviewed lifestyle steps, and clear signs for when to see a doctor.",
    hi: "आपके लक्षण अभी हल्के प्रतीत होते हैं। यहाँ सुरक्षित जीवनशैली सुझाव और डॉक्टर से मिलने के स्पष्ट संकेत दिए गए हैं।",
    mr: "तुमची लक्षणे सध्या सौम्य वाटत आहेत. येथे सुरक्षित दैनंदिन उपाय आणि डॉक्टरांना कधी भेटावे याची स्पष्ट लक्षणे दिली आहेत.",
  };

  return {
    summary: summaryByLang[input.language],
    remedies: input.approvedItems.map((item) => ({
      slug: item.slug,
      text: item.text,
    })),
    seeDoctorIf: SEE_DOCTOR_IF_DEFAULTS[input.language],
    disclaimer: DISCLAIMERS[input.language],
  };
}

export function validateSymptomOutput(raw: unknown, language: Language): SymptomComposerOutput | null {
  const parsed = SymptomComposerOutputSchema.safeParse(raw);
  if (!parsed.success) return null;

  const fullText = [
    parsed.data.summary,
    ...parsed.data.remedies.map((r) => r.text),
    ...parsed.data.seeDoctorIf,
    parsed.data.disclaimer,
  ].join(" ");
  const lower = fullText.toLowerCase();

  for (const med of denylist.medicines) {
    const medRegex = new RegExp(`\\b${med.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (medRegex.test(lower)) return null;
  }
  for (const pattern of denylist.dosageRegexes) {
    if (new RegExp(pattern, "i").test(fullText)) return null;
  }
  const allDiagnosis = [
    ...denylist.diagnosisPhrases.en,
    ...denylist.diagnosisPhrases.hi,
    ...denylist.diagnosisPhrases.mr,
  ];
  for (const phrase of allDiagnosis) {
    if (lower.includes(phrase.toLowerCase())) return null;
  }

  const doctorRegex =
    language === "en"
      ? /\b(?:doctor|clinician|physician)\b/i
      : language === "hi"
        ? /डॉक्टर|चिकित्सक/
        : /डॉक्टर|वैद्य/;
  if (!doctorRegex.test(fullText)) return null;

  return parsed.data;
}

export class MockSymptomComposerAdapter implements SymptomComposerAdapter {
  readonly providerName = "mock";
  readonly modelVersion = "mock-symptom-1.0";

  async composeJson(input: SymptomComposerInput): Promise<string> {
    return JSON.stringify(buildSymptomFallback(input));
  }
}

export class GeminiSymptomComposerAdapter implements SymptomComposerAdapter {
  readonly providerName = "gemini";
  readonly modelVersion = process.env.GEMINI_TEXT_MODEL ?? "gemini-2.5-flash";

  async composeJson(input: SymptomComposerInput): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set");
    }

    const promptText = [
      "You are Plainly. Rephrase ONLY the provided lifestyle items in simple, friendly language.",
      "Do NOT add new remedies, medicines, dosages, or diagnoses.",
      "Always include 2-3 concrete seeDoctorIf criteria (e.g. not better in 3 days, gets worse, new fever/chest pain).",
      `Target language: ${input.language}.`,
      "Return ONLY JSON matching { summary, remedies: [{ slug, text }], seeDoctorIf: string[], disclaimer: string }.",
      `Input: ${JSON.stringify(input)}`,
    ].join("\n");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelVersion}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini symptom composer failed with status ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty Gemini response");
    return text;
  }
}

export function getSymptomComposerAdapter(): SymptomComposerAdapter {
  const provider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  return provider === "gemini"
    ? new GeminiSymptomComposerAdapter()
    : new MockSymptomComposerAdapter();
}

export class SymptomComposerService {
  constructor(private readonly adapter: SymptomComposerAdapter = getSymptomComposerAdapter()) {}

  async compose(input: SymptomComposerInput): Promise<{
    output: SymptomComposerOutput;
    modelVersion: string;
    usedFallback: boolean;
  }> {
    if (input.urgency === "MODERATE" || input.approvedItems.length === 0) {
      return {
        output: buildSymptomFallback(input),
        modelVersion: "deterministic-symptom-v1",
        usedFallback: true,
      };
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await this.adapter.composeJson(input);
        const parsed: unknown = JSON.parse(raw.trim());
        const validated = validateSymptomOutput(parsed, input.language);
        if (validated) {
          return {
            output: validated,
            modelVersion: this.adapter.modelVersion,
            usedFallback: false,
          };
        }
      } catch {
        // Retry once then fallback
      }
    }

    return {
      output: buildSymptomFallback(input),
      modelVersion: "deterministic-symptom-fallback-v1",
      usedFallback: true,
    };
  }
}
