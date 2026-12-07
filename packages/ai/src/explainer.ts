import type { ExplanationInput, ExplanationOutput } from "@plainly/shared";
import { buildFallbackExplanation, buildUrgentExplanation } from "./fallbacks";
import { validateExplanationOutput } from "./validator";

export const EXPLAIN_PROMPT_VERSION = "explain.v1";

export interface ExplainModelAdapter {
  readonly providerName: string;
  readonly modelVersion: string;
  generateExplanationJson(input: ExplanationInput): Promise<string>;
}

export class MockExplainAdapter implements ExplainModelAdapter {
  readonly providerName = "mock";
  readonly modelVersion = "mock-explain-1.0";

  async generateExplanationJson(input: ExplanationInput): Promise<string> {
    // Returns clean, Grade-8 compliant JSON using only input values
    return JSON.stringify(buildFallbackExplanation(input));
  }
}

export class GeminiExplainAdapter implements ExplainModelAdapter {
  readonly providerName = "gemini";
  readonly modelVersion = process.env.GEMINI_TEXT_MODEL ?? "gemini-2.5-flash";

  async generateExplanationJson(input: ExplanationInput): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set");
    }

    const promptText = [
      "You are Plainly, a friendly health communication assistant.",
      "Use Grade 8 plain language and short sentences. Never diagnose, never name medicines or dosages.",
      "Only use numbers that appear in the input JSON (or 108/112). Include a see-a-doctor line and 2-3 questionsForDoctor.",
      `Target language: ${input.language}.`,
      "Return ONLY JSON matching { summary, perTest: [{ testCode, plainMeaning, whatToDo }], questionsForDoctor: string[], disclaimer: string }.",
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
      throw new Error(`Gemini explain API failed with status ${res.status}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini explain API returned empty response");
    }
    return text;
  }
}

export function getExplainModelAdapter(): ExplainModelAdapter {
  const provider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  if (provider === "gemini") {
    return new GeminiExplainAdapter();
  }
  return new MockExplainAdapter();
}

export interface ExplanationServiceResult {
  output: ExplanationOutput;
  modelVersion: string;
  promptVersion: string;
  usedFallback: boolean;
}

export class ExplanationService {
  constructor(private readonly adapter: ExplainModelAdapter = getExplainModelAdapter()) {}

  async explain(input: ExplanationInput): Promise<ExplanationServiceResult> {
    // Rule 2: URGENT results skip the LLM completely
    if (input.overallBand === "URGENT") {
      return {
        output: buildUrgentExplanation(input),
        modelVersion: "deterministic-urgent-v1",
        promptVersion: "urgent-template-v1",
        usedFallback: true,
      };
    }

    // Attempt 1 + 1 retry if validation or JSON parsing fails
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const rawJson = await this.adapter.generateExplanationJson(input);
        const parsed: unknown = JSON.parse(rawJson.trim());
        const validation = validateExplanationOutput(parsed, input);
        if (validation.ok) {
          return {
            output: validation.output,
            modelVersion: this.adapter.modelVersion,
            promptVersion: EXPLAIN_PROMPT_VERSION,
            usedFallback: false,
          };
        }
      } catch {
        // Retry once, then fall back to deterministic template
      }
    }

    return {
      output: buildFallbackExplanation(input),
      modelVersion: "deterministic-fallback-v1",
      promptVersion: EXPLAIN_PROMPT_VERSION,
      usedFallback: true,
    };
  }
}
