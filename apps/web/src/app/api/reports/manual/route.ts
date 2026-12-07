import { NextResponse } from "next/server";
import { ManualReportInputSchema } from "@plainly/shared";
import { isSuspiciousValue } from "@plainly/normalizer";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";
import { runReportAnalysis } from "@/lib/pipelines/reportPipeline";

export const POST = withAuditLog(
  "REPORT_MANUAL_ENTRY",
  "reports",
  async (req, _ctx, userId) => {
    const blocked = await requireConsent(userId, "process_reports");
    if (blocked) return blocked;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    }

    const parsed = ManualReportInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const report = await prisma.report.create({
      data: {
        userId,
        status: "CONFIRMED",
        reportDate: parsed.data.reportDate ?? null,
        values: {
          create: parsed.data.values.map((v) => ({
            testCode: v.testCode,
            rawName: v.rawName ?? v.testCode,
            value: v.value,
            unit: v.unit,
            referenceRange: v.referenceRange ?? null,
            suspicious: isSuspiciousValue(v.testCode, v.value),
            lowConfidence: false,
            confirmed: true,
          })),
        },
      },
      select: { id: true, status: true },
    });

    const analysis = await runReportAnalysis(report.id, userId);

    return NextResponse.json(
      { ok: true, reportId: report.id, status: "ANALYSED", overallBand: analysis.overallBand },
      { status: 201 },
    );
  },
  getSessionUserId,
);
