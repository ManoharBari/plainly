import { describe, it, expect, vi, beforeEach } from "vitest";
import { ExplanationService, type ExplainModelAdapter } from "@plainly/ai";

const {
  mockReportFindFirst,
  mockReportValueFindMany,
  mockRuleSetUpsert,
  mockTx,
} = vi.hoisted(() => ({
  mockReportFindFirst: vi.fn(),
  mockReportValueFindMany: vi.fn(),
  mockRuleSetUpsert: vi.fn(),
  mockTx: {
    analysis: { create: vi.fn() },
    report: { update: vi.fn() },
  },
}));

vi.mock("@plainly/db", () => ({
  prisma: {
    report: { findFirst: mockReportFindFirst },
    reportValue: { findMany: mockReportValueFindMany },
    ruleSet: { upsert: mockRuleSetUpsert },
    $transaction: async (cb: (tx: typeof mockTx) => Promise<void>) => cb(mockTx),
  },
}));

import { runReportAnalysis } from "@/lib/pipelines/reportPipeline";

describe("Serverless report analysis pipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRuleSetUpsert.mockResolvedValue({ id: "rs_1" });
    mockTx.analysis.create.mockResolvedValue({});
    mockTx.report.update.mockResolvedValue({});
  });

  it("classifies confirmed values, calls LLM with de-identified input, and saves Analysis", async () => {
    mockReportFindFirst.mockResolvedValue({
      id: "rep_1",
      createdAt: new Date("2026-12-01T00:00:00Z"),
      user: { dob: new Date("1985-04-10T00:00:00Z"), sex: "female", language: "en" },
      values: [{ testCode: "FASTING_GLUCOSE", value: 112, unit: "mg/dL" }],
    });
    mockReportValueFindMany.mockResolvedValue([
      { testCode: "FASTING_GLUCOSE", value: 100, report: { createdAt: new Date("2026-11-01T00:00:00Z") } },
      { testCode: "FASTING_GLUCOSE", value: 112, report: { createdAt: new Date("2026-12-01T00:00:00Z") } },
    ]);

    const generateSpy = vi.fn().mockResolvedValue(
      JSON.stringify({
        summary: "Your fasting sugar is 112 mg/dL. Please talk with a doctor.",
        perTest: [
          {
            testCode: "FASTING_GLUCOSE",
            plainMeaning: "Your fasting sugar is 112 mg/dL, slightly above normal.",
            whatToDo: "Schedule a check-in with your doctor.",
          },
        ],
        questionsForDoctor: ["What does this mean?", "When should I retest?"],
        disclaimer: "Informational only. Not a substitute for a doctor.",
      }),
    );

    const adapter: ExplainModelAdapter = {
      providerName: "mock",
      modelVersion: "mock-1.0",
      generateExplanationJson: generateSpy,
    };

    const result = await runReportAnalysis("rep_1", "user_1", new ExplanationService(adapter));

    expect(result.overallBand).toBe("WATCH");
    expect(result.ruleSetVersion).toBe("1.0.0");
    expect(result.modelVersion).toBe("mock-1.0");
    expect(result.promptVersion).toBe("explain.v1");
    expect(result.usedFallback).toBe(false);

    const sentInput = generateSpy.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sentInput.phone).toBeUndefined();
    expect(sentInput.labName).toBeUndefined();
    expect(sentInput.name).toBeUndefined();

    expect(mockTx.analysis.create).toHaveBeenCalledTimes(1);
    expect(mockTx.report.update).toHaveBeenCalledWith({
      where: { id: "rep_1" },
      data: { status: "ANALYSED" },
    });
  });
});
