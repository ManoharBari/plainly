import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { createSignedFileToken } from "@/lib/auth/fileToken";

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
      status: true,
      mimeType: true,
      storageKey: true,
      labName: true,
      reportDate: true,
      errorMessage: true,
      createdAt: true,
      values: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          testCode: true,
          rawName: true,
          value: true,
          unit: true,
          referenceRange: true,
          suspicious: true,
          lowConfidence: true,
          confirmed: true,
        },
      },
      analyses: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          overallBand: true,
          ruleSetVersion: true,
          modelVersion: true,
          promptVersion: true,
          language: true,
          payloadJson: true,
          translations: true,
          createdAt: true,
        },
      },
    },
  });

  if (!report) {
    return NextResponse.json({ error: "REPORT_NOT_FOUND" }, { status: 404 });
  }

  let fileUrl: string | null = null;
  if (report.storageKey) {
    const { token, exp } = createSignedFileToken(report.id, userId, 120);
    fileUrl = `/api/reports/${report.id}/file?token=${encodeURIComponent(token)}&exp=${exp}`;
  }

  return NextResponse.json({
    report: {
      id: report.id,
      status: report.status,
      mimeType: report.mimeType,
      labName: report.labName,
      reportDate: report.reportDate,
      errorMessage: report.errorMessage,
      createdAt: report.createdAt.toISOString(),
      fileUrl,
      values: report.values,
      analysis: report.analyses[0] ?? null,
    },
  });
}
