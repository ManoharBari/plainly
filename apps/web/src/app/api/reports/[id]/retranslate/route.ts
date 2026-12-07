import { NextResponse } from "next/server";
import { LanguageSchema, type ExplanationInput, type ExplanationOutput } from "@plainly/shared";
import { ExplanationService } from "@plainly/ai";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "process_reports");
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsedLang = LanguageSchema.safeParse((body as { language?: unknown })?.language);
  if (!parsedLang.success) {
    return NextResponse.json({ error: "INVALID_LANGUAGE" }, { status: 400 });
  }
  const targetLang = parsedLang.data;

  const { id } = await context.params;
  const report = await prisma.report.findFirst({
    where: { id, userId },
    select: {
      id: true,
      user: { select: { sex: true } },
      analyses: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          overallBand: true,
          payloadJson: true,
          translations: true,
        },
      },
    },
  });

  const analysis = report?.analyses[0];
  if (!report || !analysis) {
    return NextResponse.json({ error: "ANALYSIS_NOT_FOUND" }, { status: 404 });
  }

  const existingTranslations = (analysis.translations ?? {}) as Record<string, ExplanationOutput>;
  if (existingTranslations[targetLang]) {
    return NextResponse.json({
      ok: true,
      language: targetLang,
      explanation: existingTranslations[targetLang],
    });
  }

  const payload = analysis.payloadJson as {
    classifications?: Array<{
      testCode: string;
      value: number;
      unit: string;
      band: ExplanationInput["overallBand"];
      label: string;
      ruleId: string;
    }>;
    trends?: Array<{
      testCode: string;
      direction: "UP" | "DOWN" | "STABLE" | "INSUFFICIENT_DATA";
      delta: number;
      windowDays: number;
    }>;
  };

  const trendsByCode = new Map((payload.trends ?? []).map((t) => [t.testCode, t]));
  const explanationInput: ExplanationInput = {
    tests: (payload.classifications ?? []).map((c) => {
      const tr = trendsByCode.get(c.testCode);
      return {
        testCode: c.testCode,
        value: c.value,
        unit: c.unit,
        band: c.band,
        label: c.label,
        ruleId: c.ruleId,
        trend: {
          direction: tr?.direction ?? "INSUFFICIENT_DATA",
          delta: tr?.delta ?? 0,
          windowDays: tr?.windowDays ?? 0,
        },
      };
    }),
    overallBand: analysis.overallBand as ExplanationInput["overallBand"],
    language: targetLang,
    ageGroup: "adult",
    sex: report.user.sex,
  };

  const service = new ExplanationService();
  const result = await service.explain(explanationInput);

  await prisma.analysis.update({
    where: { id: analysis.id },
    data: {
      translations: {
        ...existingTranslations,
        [targetLang]: result.output,
      },
    },
  });

  return NextResponse.json({
    ok: true,
    language: targetLang,
    explanation: result.output,
  });
}
