import { prisma, type Prisma } from "@plainly/db";
import { ExtractionService, ExplanationService } from "@plainly/ai";
import { normalizeExtractedValues } from "@plainly/normalizer";
import {
  classify,
  computeTrend,
  loadDefaultRuleSet,
  overallUrgency,
} from "@plainly/rules";
import { decryptBuffer, type ExplanationInput, type Language } from "@plainly/shared";
import { getObjectStorage } from "@plainly/storage";

export function deriveAgeGroup(dob: Date | null | undefined): ExplanationInput["ageGroup"] {
  if (!dob) return "unknown";
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  if (age < 30) return "young_adult";
  if (age >= 60) return "older_adult";
  return "adult";
}

/**
 * Serverless report extraction pipeline (replaces BullMQ extract-report worker).
 */
export async function runReportExtraction(
  reportId: string,
  extractionService = new ExtractionService(),
): Promise<{ status: string; count: number }> {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    select: { id: true, storageKey: true, mimeType: true },
  });

  if (!report || !report.storageKey || !report.mimeType) {
    throw new Error(`Report ${reportId} missing storageKey or mimeType`);
  }

  await prisma.report.update({
    where: { id: reportId },
    data: { status: "EXTRACTING", errorMessage: null },
  });

  try {
    const storage = getObjectStorage();
    const encryptedBytes = await storage.getObject(report.storageKey);
    const plaintextBytes = decryptBuffer(encryptedBytes);

    const extracted = await extractionService.extract([
      { data: plaintextBytes, mimeType: report.mimeType },
    ]);

    const normalized = normalizeExtractedValues(extracted.report.values);
    if (normalized.length === 0) {
      const errorCode =
        extracted.report.values.length > 0
          ? "NO_SUPPORTED_TESTS_FOUND"
          : "NO_VALUES_FOUND";
      await prisma.report.update({
        where: { id: reportId },
        data: { status: "FAILED", errorMessage: errorCode },
      });
      return { status: "FAILED", count: 0 };
    }

    await prisma.$transaction(async (tx) => {
      await tx.reportValue.deleteMany({ where: { reportId } });
      await tx.reportValue.createMany({
        data: normalized.map((v) => ({
          reportId,
          testCode: v.testCode,
          rawName: v.rawName,
          value: v.value,
          unit: v.unit,
          referenceRange: v.referenceRange ?? null,
          suspicious: v.suspicious,
          lowConfidence: v.lowConfidence,
          confirmed: false,
        })),
      });
      await tx.report.update({
        where: { id: reportId },
        data: {
          status: "NEEDS_CONFIRMATION",
          labName: extracted.report.labName ?? null,
          reportDate: extracted.report.reportDate ?? null,
          errorMessage: null,
        },
      });
    });

    return { status: "NEEDS_CONFIRMATION", count: normalized.length };
  } catch {
    await prisma.report.update({
      where: { id: reportId },
      data: { status: "FAILED", errorMessage: "EXTRACTION_FAILED" },
    });
    return { status: "FAILED", count: 0 };
  }
}

/**
 * Serverless report classification + plain-language explanation pipeline
 * (replaces BullMQ report.confirmed worker).
 */
export async function runReportAnalysis(
  reportId: string,
  userId: string,
  explanationService = new ExplanationService(),
): Promise<{
  reportId: string;
  overallBand: string;
  ruleSetVersion: string;
  modelVersion: string;
  promptVersion: string;
  usedFallback: boolean;
}> {
  const report = await prisma.report.findFirst({
    where: { id: reportId, userId },
    select: {
      id: true,
      createdAt: true,
      user: { select: { dob: true, sex: true, language: true } },
      values: {
        where: { confirmed: true },
        select: { testCode: true, value: true, unit: true },
      },
    },
  });

  if (!report || report.values.length === 0) {
    throw new Error(`Confirmed report ${reportId} not found or has no confirmed values`);
  }

  const ruleSet = loadDefaultRuleSet();
  const classifications = classify(
    report.values.map((v) => ({
      testCode: v.testCode,
      value: v.value,
      unit: v.unit,
    })),
    { sex: report.user.sex },
    ruleSet,
  );
  const overallBand = overallUrgency(classifications);

  const historyRows = await prisma.reportValue.findMany({
    where: {
      confirmed: true,
      report: { userId },
      testCode: { in: report.values.map((v) => v.testCode) },
    },
    select: {
      testCode: true,
      value: true,
      report: { select: { createdAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const trendsByCode = new Map<string, ReturnType<typeof computeTrend>>();
  for (const c of classifications) {
    if (!trendsByCode.has(c.testCode)) {
      const points = historyRows
        .filter((h) => h.testCode === c.testCode)
        .map((h) => ({ value: h.value, measuredAt: h.report.createdAt }));
      trendsByCode.set(c.testCode, computeTrend(points, c.testCode));
    }
  }

  const explanationInput: ExplanationInput = {
    tests: classifications.map((c) => {
      const trend = trendsByCode.get(c.testCode) ?? {
        direction: "INSUFFICIENT_DATA" as const,
        delta: 0,
        windowDays: 0,
      };
      return {
        testCode: c.testCode,
        value: c.value,
        unit: c.unit,
        band: c.band,
        label: c.label,
        ruleId: c.ruleId,
        trend: {
          direction: trend.direction,
          delta: trend.delta,
          windowDays: trend.windowDays,
        },
      };
    }),
    overallBand,
    language: report.user.language as Language,
    ageGroup: deriveAgeGroup(report.user.dob),
    sex: report.user.sex,
  };

  const result = await explanationService.explain(explanationInput);

  const ruleSetRecord = await prisma.ruleSet.upsert({
    where: { version: ruleSet.version },
    update: {},
    create: { version: ruleSet.version },
    select: { id: true },
  });

  await prisma.$transaction(async (tx) => {
    await tx.analysis.create({
      data: {
        reportId: report.id,
        ruleSetId: ruleSetRecord.id,
        overallBand,
        ruleSetVersion: ruleSet.version,
        modelVersion: result.modelVersion,
        promptVersion: result.promptVersion,
        language: explanationInput.language,
        payloadJson: JSON.parse(
          JSON.stringify({
            explanation: result.output,
            classifications,
            trends: Array.from(trendsByCode.values()),
            usedFallback: result.usedFallback,
          }),
        ) as Prisma.InputJsonValue,
        translations: JSON.parse(
          JSON.stringify({
            [explanationInput.language]: result.output,
          }),
        ) as Prisma.InputJsonValue,
      },
    });

    await tx.report.update({
      where: { id: report.id },
      data: { status: "ANALYSED" },
    });
  });

  return {
    reportId: report.id,
    overallBand,
    ruleSetVersion: ruleSet.version,
    modelVersion: result.modelVersion,
    promptVersion: result.promptVersion,
    usedFallback: result.usedFallback,
  };
}
