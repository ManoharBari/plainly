import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import { filterContraindicatedRemedies, type KnowledgeItemCandidate } from "@plainly/rules";
import type { ExplanationOutput, Language } from "@plainly/shared";
import { getSessionUserId } from "@/lib/auth/session";
import { hasActiveConsent, requireConsent } from "@/lib/consent";

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "share_with_llm_provider");
  if (blocked) return blocked;

  const [canReadReports, canUseSymptoms, user] = await Promise.all([
    hasActiveConsent(userId, "process_reports"),
    hasActiveConsent(userId, "symptom_assistant"),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        language: true,
        healthProfile: {
          select: { conditions: true, medications: true, allergies: true },
        },
        reports: {
          where: { status: "ANALYSED" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            reportDate: true,
            analyses: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: {
                overallBand: true,
                ruleSetVersion: true,
                payloadJson: true,
              },
            },
          },
        },
      },
    }),
  ]);

  if (!user) {
    return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
  }

  const lang = user.language as Language;

  let latestReport: {
    overallBand: string;
    ruleSetVersion: string;
    reportDate: string | null;
    summary: string;
    perTest: Array<{ testCode: string; value: number; unit: string; band: string }>;
    questionsForDoctor: string[];
  } | null = null;

  if (canReadReports && user.reports[0]?.analyses[0]) {
    const analysis = user.reports[0].analyses[0];
    const payload = (analysis.payloadJson ?? {}) as {
      explanation?: ExplanationOutput;
      classifications?: Array<{ testCode: string; value: number; unit: string; band: string }>;
    };
    latestReport = {
      overallBand: analysis.overallBand,
      ruleSetVersion: analysis.ruleSetVersion,
      reportDate: user.reports[0].reportDate,
      summary: payload.explanation?.summary ?? "",
      perTest: payload.classifications ?? [],
      questionsForDoctor: payload.explanation?.questionsForDoctor ?? [],
    };
  }

  let safeLifestyleTips: Array<{ slug: string; text: string }> = [];
  if (canUseSymptoms) {
    const demoMode = process.env.DEMO_MODE === "true";
    const allowedStatuses = demoMode ? ["approved", "pending_review"] : ["approved"];
    const rows = await prisma.knowledgeItem.findMany({
      where: { reviewStatus: { in: allowedStatuses } },
      take: 15,
      orderBy: { createdAt: "asc" },
    });

    const candidates: KnowledgeItemCandidate[] = rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      tags: r.tags,
      isHerbal: r.isHerbal,
      remedyText: (r.remedyText ?? {}) as Record<string, string>,
      contraindications: (r.contraindications ?? {}) as KnowledgeItemCandidate["contraindications"],
      source: r.source,
      reviewStatus: r.reviewStatus,
    }));

    const filtered = filterContraindicatedRemedies(
      candidates,
      {
        conditions: user.healthProfile?.conditions ?? [],
        medications: user.healthProfile?.medications ?? [],
        allergies: user.healthProfile?.allergies ?? [],
      },
      { demoMode },
    );

    safeLifestyleTips = filtered.slice(0, 4).map((item) => ({
      slug: item.slug,
      text: item.remedyText[lang] ?? item.remedyText.en ?? item.slug,
    }));
  }

  return NextResponse.json({
    language: lang,
    latestReport,
    safeLifestyleTips,
  });
}
