import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import type { ExplanationOutput } from "@plainly/shared";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { generateDoctorSummaryPdf } from "@/lib/pdf";

function computeAgeYears(dob: Date | null): number | null {
  if (!dob) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "process_reports");
  if (blocked) return blocked;

  const { id } = await context.params;
  const report = await prisma.report.findFirst({
    where: { id, userId },
    select: {
      id: true,
      reportDate: true,
      createdAt: true,
      user: {
        select: {
          dob: true,
          sex: true,
          healthProfile: { select: { medications: true } },
        },
      },
      values: {
        where: { confirmed: true },
        select: { testCode: true, value: true, unit: true },
      },
      analyses: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { payloadJson: true },
      },
    },
  });

  if (!report) {
    return NextResponse.json({ error: "REPORT_NOT_FOUND" }, { status: 404 });
  }

  const payload = (report.analyses[0]?.payloadJson ?? {}) as {
    explanation?: ExplanationOutput;
    classifications?: Array<{ testCode: string; band: string }>;
    trends?: Array<{ testCode: string; direction: string; delta: number; windowDays: number }>;
  };

  const bandByCode = new Map(
    (payload.classifications ?? []).map((c) => [c.testCode, c.band]),
  );
  const reportDate = report.reportDate ?? report.createdAt.toISOString().slice(0, 10);

  const trendNotes = (payload.trends ?? [])
    .filter((t) => t.direction !== "INSUFFICIENT_DATA")
    .map((t) => `${t.testCode}: ${t.direction} (${t.delta >= 0 ? "+" : ""}${t.delta} over ${t.windowDays} days)`);

  const pdfBytes = await generateDoctorSummaryPdf({
    ageYears: computeAgeYears(report.user.dob),
    sex: report.user.sex,
    medications: report.user.healthProfile?.medications ?? [],
    reportDate,
    values: report.values.map((v) => ({
      testCode: v.testCode,
      value: v.value,
      unit: v.unit,
      band: bandByCode.get(v.testCode) ?? "CONFIRMED",
      date: reportDate,
    })),
    trendNotes,
    questionsForDoctor: payload.explanation?.questionsForDoctor ?? [
      "What do these results mean for my overall health?",
      "When should I repeat these tests?",
    ],
  });

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="plainly-doctor-summary-${report.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
