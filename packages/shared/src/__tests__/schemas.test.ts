import { describe, it, expect } from "vitest";
import {
  TestCodeSchema,
  ReportValueSchema,
  ClassificationSchema,
  AnalysisResultSchema,
  TriageResultSchema,
  RemedySuggestionSchema,
  HealthProfileInputSchema,
} from "../index";

describe("@plainly/shared schemas", () => {
  it("validates TestCode enum values", () => {
    expect(TestCodeSchema.parse("FASTING_GLUCOSE")).toBe("FASTING_GLUCOSE");
    expect(TestCodeSchema.parse("HBA1C")).toBe("HBA1C");
    expect(TestCodeSchema.parse("BP_SYSTOLIC")).toBe("BP_SYSTOLIC");
    expect(() => TestCodeSchema.parse("UNKNOWN_TEST")).toThrow();
  });

  it("validates ReportValue, Classification, and AnalysisResult", () => {
    const val = ReportValueSchema.parse({
      testCode: "FASTING_GLUCOSE",
      value: 96,
      unit: "mg/dL",
    });
    const cls = ClassificationSchema.parse({
      band: "normal",
      label: "Normal",
      ruleId: "fg_normal_v1",
      ruleSetVersion: "1.0.0",
    });
    const analysis = AnalysisResultSchema.parse({
      reportId: "rep_123",
      values: [{ input: val, classification: cls }],
      overallBand: "normal",
      plainLanguageSummary: "Your fasting sugar is within the normal range.",
      seeDoctorGuidance: "Please consult a doctor for medical advice.",
      ruleSetVersion: "1.0.0",
      modelVersion: "mock-1.0",
      createdAt: new Date().toISOString(),
    });
    expect(analysis.overallBand).toBe("normal");
  });

  it("validates TriageResult and RemedySuggestion", () => {
    const triage = TriageResultSchema.parse({
      isRedFlag: true,
      urgency: "emergency",
      matchedRules: ["chest_pain"],
      guidance: "Call emergency services immediately.",
      ruleSetVersion: "1.0.0",
    });
    expect(triage.emergencyNumbers).toEqual(["108", "112"]);

    const remedy = RemedySuggestionSchema.parse({
      id: "rem_1",
      title: "Warm water hydration",
      description: "Sip warm water slowly.",
      category: "home",
      source: "MoHFW placeholder",
      reviewStatus: "pending_review",
    });
    expect(remedy.reviewStatus).toBe("pending_review");
  });

  it("validates HealthProfileInputSchema", () => {
    const profile = HealthProfileInputSchema.parse({
      dob: "1990-05-12",
      sex: "female",
      language: "hi",
      conditions: ["Hypertension"],
      medications: ["Amlodipine 5mg"],
      allergies: [],
    });
    expect(profile.language).toBe("hi");
  });
});
