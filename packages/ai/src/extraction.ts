import { ExtractedReportSchema, type ExtractedReport } from "@plainly/shared";

export interface ReportPageImage {
  data: Buffer;
  mimeType: string;
}

export interface VisionExtractParams {
  images: ReportPageImage[];
  temperature: 0;
  systemPrompt: string;
}

export interface VisionModelAdapter {
  readonly providerName: string;
  readonly modelVersion: string;
  extractReportJson(params: VisionExtractParams): Promise<string>;
}

export class ExtractionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractionValidationError";
  }
}

const EXTRACTION_SYSTEM_PROMPT = [
  "You are a medical lab report data extractor.",
  "Extract ONLY lab test and vital sign measurements into strict JSON matching:",
  '{ "labName": string | null, "reportDate": string | null, "values": [{ "rawName": string, "value": number | string, "unit": string, "referenceRange": string | null }] }',
  "CRITICAL PRIVACY RULE: Completely ignore and DO NOT output any patient name, phone number, address, email, doctor name, or patient ID.",
  "Look carefully for any blood glucose/sugar (Fasting/FBS, Post-Prandial/PPBS, Random/RBS), HbA1c, Blood Pressure (BP, Systolic, Diastolic), and Complete Blood Count (Hemoglobin, WBC, Platelets, RBC, Hematocrit/PCV, MCV) readings anywhere in the image or PDF.",
  "Copy each test's label into rawName and its numeric result (or '120/80' for BP) into value.",
  "Return ONLY valid JSON without markdown code fences.",
].join(" ");

const PII_KEYS = new Set([
  "patientName",
  "patient_name",
  "name",
  "phone",
  "mobile",
  "email",
  "address",
  "patientId",
  "patient_id",
  "dob",
  "age",
  "aadhaar",
]);

function stripIdentifierKeys(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(stripIdentifierKeys);
  }
  if (obj && typeof obj === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (!PII_KEYS.has(key)) {
        cleaned[key] = stripIdentifierKeys(val);
      }
    }
    return cleaned;
  }
  return obj;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch?.[1]?.trim() ?? trimmed;
}

export class MockVisionAdapter implements VisionModelAdapter {
  readonly providerName = "mock";
  readonly modelVersion = "mock-vision-1.0";

  async extractReportJson(_params: VisionExtractParams): Promise<string> {
    return JSON.stringify({
      labName: "Sample Diagnostics",
      reportDate: "2026-12-01",
      values: [
        { rawName: "Fasting Blood Sugar", value: 108, unit: "mg/dL", referenceRange: "70-100" },
        { rawName: "HbA1c", value: 6.1, unit: "%", referenceRange: "< 5.7" },
        { rawName: "BP", value: "128/82", unit: "mmHg" },
      ],
    });
  }
}

export class GeminiVisionAdapter implements VisionModelAdapter {
  readonly providerName = "gemini";
  readonly modelVersion = process.env.GEMINI_VISION_MODEL ?? "gemini-2.5-flash";

  async extractReportJson(params: VisionExtractParams): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set");
    }

    const parts: Array<Record<string, unknown>> = [{ text: params.systemPrompt }];
    for (const img of params.images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data.toString("base64"),
        },
      });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelVersion}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: params.temperature,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini API request failed with status ${res.status}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini API returned empty response");
    }
    return text;
  }
}

export function getVisionModelAdapter(): VisionModelAdapter {
  const provider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  if (provider === "gemini") {
    return new GeminiVisionAdapter();
  }
  return new MockVisionAdapter();
}

export class ExtractionService {
  constructor(private readonly adapter: VisionModelAdapter = getVisionModelAdapter()) {}

  async extract(images: ReportPageImage[]): Promise<{
    report: ExtractedReport;
    provider: string;
    modelVersion: string;
  }> {
    if (images.length === 0) {
      throw new ExtractionValidationError("At least one page image is required for extraction");
    }

    let lastError: unknown;
    // Initial attempt + 1 retry on schema/JSON validation failure
    for (let attempt = 0; attempt < 2; attempt++) {
      const rawJson = await this.adapter.extractReportJson({
        images,
        temperature: 0,
        systemPrompt: EXTRACTION_SYSTEM_PROMPT,
      });

      try {
        const parsedJson: unknown = JSON.parse(extractJsonText(rawJson));
        const stripped = stripIdentifierKeys(parsedJson);
        const validated = ExtractedReportSchema.safeParse(stripped);
        if (validated.success) {
          return {
            report: validated.data,
            provider: this.adapter.providerName,
            modelVersion: this.adapter.modelVersion,
          };
        }
        lastError = validated.error;
      } catch (err) {
        lastError = err;
      }
    }

    throw new ExtractionValidationError(
      `Extraction output failed schema validation after retry: ${(lastError as Error)?.message ?? "unknown error"}`,
    );
  }
}
