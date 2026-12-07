import { describe, it, expect, vi } from "vitest";
import type { ExplanationInput, ExplanationOutput } from "@plainly/shared";
import {
  ExplanationService,
  validateExplanationOutput,
  type ExplainModelAdapter,
} from "../index";

const baseInput: ExplanationInput = {
  tests: [
    {
      testCode: "FASTING_GLUCOSE",
      value: 118,
      unit: "mg/dL",
      band: "WATCH",
      label: "Prediabetic Fasting Range",
      ruleId: "fg_watch",
      trend: { direction: "INSUFFICIENT_DATA", delta: 0, windowDays: 0 },
    },
  ],
  overallBand: "WATCH",
  language: "en",
  ageGroup: "adult",
  sex: "male",
};

const validOutput: ExplanationOutput = {
  summary: "Your fasting sugar is 118 mg/dL. Please talk with a doctor soon.",
  perTest: [
    {
      testCode: "FASTING_GLUCOSE",
      plainMeaning: "Your fasting blood sugar is 118 mg/dL, which is slightly above the usual range.",
      whatToDo: "Schedule a visit with your doctor to review this result.",
    },
  ],
  questionsForDoctor: [
    "What does this reading mean for my health?",
    "When should I test again?",
  ],
  disclaimer: "Informational only. Not a medical diagnosis or a substitute for a doctor.",
};

describe("validateExplanationOutput", () => {
  it("accepts a valid Grade-8 explanation with matching numbers and doctor line", () => {
    const res = validateExplanationOutput(validOutput, baseInput);
    expect(res.ok).toBe(true);
  });

  it("rejects mismatched numbers", () => {
    const bad: ExplanationOutput = {
      ...validOutput,
      summary: "Your fasting sugar is 145 mg/dL. Please talk with a doctor.",
    };
    const res = validateExplanationOutput(bad, baseInput);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.failures.some((f) => f.code === "UNMATCHED_NUMBER")).toBe(true);
    }
  });

  it("rejects medicine names and dosage patterns", () => {
    const bad: ExplanationOutput = {
      ...validOutput,
      perTest: [
        {
          testCode: "FASTING_GLUCOSE",
          plainMeaning: "Your sugar is 118 mg/dL. Ask a doctor about Metformin 500 mg tablet.",
          whatToDo: "See a doctor.",
        },
      ],
    };
    const res = validateExplanationOutput(bad, baseInput);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.failures.some((f) => f.code === "FORBIDDEN_MEDICINE_OR_DOSAGE")).toBe(true);
    }
  });

  it("rejects diagnosis phrases and missing see-a-doctor line", () => {
    const bad: ExplanationOutput = {
      ...validOutput,
      summary: "You have diabetes based on 118 mg/dL.",
      perTest: [
        {
          testCode: "FASTING_GLUCOSE",
          plainMeaning: "Your sugar is 118 mg/dL.",
          whatToDo: "Eat healthy food.",
        },
      ],
      disclaimer: "Informational only.",
    };
    const res = validateExplanationOutput(bad, baseInput);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.failures.some((f) => f.code === "FORBIDDEN_DIAGNOSIS_PHRASE")).toBe(true);
      expect(res.failures.some((f) => f.code === "MISSING_SEE_DOCTOR_LINE")).toBe(true);
    }
  });
});

describe("ExplanationService retry, fallback, and URGENT bypass", () => {
  it("retries once on invalid output and falls back to deterministic template if still invalid", async () => {
    const generateMock = vi.fn().mockResolvedValue(
      JSON.stringify({
        ...validOutput,
        summary: "Your sugar is 999 mg/dL. Talk to a doctor.",
      }),
    );

    const adapter: ExplainModelAdapter = {
      providerName: "test",
      modelVersion: "test-1.0",
      generateExplanationJson: generateMock,
    };

    const service = new ExplanationService(adapter);
    const result = await service.explain(baseInput);

    expect(generateMock).toHaveBeenCalledTimes(2);
    expect(result.usedFallback).toBe(true);
    expect(result.modelVersion).toBe("deterministic-fallback-v1");
  });

  it("skips LLM completely when overallBand is URGENT", async () => {
    const generateMock = vi.fn();
    const adapter: ExplainModelAdapter = {
      providerName: "test",
      modelVersion: "test-1.0",
      generateExplanationJson: generateMock,
    };

    const urgentInput: ExplanationInput = {
      ...baseInput,
      overallBand: "URGENT",
      tests: [{ ...baseInput.tests[0]!, value: 45, band: "URGENT", ruleId: "fg_urgent_low" }],
    };

    const service = new ExplanationService(adapter);
    const result = await service.explain(urgentInput);

    expect(generateMock).not.toHaveBeenCalled();
    expect(result.modelVersion).toBe("deterministic-urgent-v1");
    expect(result.output.summary).toContain("108");
  });
});
