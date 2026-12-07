import { NextResponse } from "next/server";
import { ConfirmReportInputSchema } from "@plainly/shared";
import { isSuspiciousValue } from "@plainly/normalizer";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";
import { runReportAnalysis } from "@/lib/pipelines/reportPipeline";

export const POST = withAuditLog<{ params: Promise<{ id: string }> }>(
  "REPORT_CONFIRM",
  "reports",
  async (req, context, userId) => {
    const blocked = await requireConsent(userId, "process_reports");
    if (blocked) return blocked;

    const { id } = await context.params;
    const existing = await prisma.report.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "REPORT_NOT_FOUND" }, { status: 404 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    }

    const parsed = ConfirmReportInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.reportValue.deleteMany({ where: { reportId: id } });
      await tx.reportValue.createMany({
        data: parsed.data.values.map((v) => ({
          reportId: id,
          testCode: v.testCode,
          rawName: v.rawName ?? v.testCode,
          value: v.value,
          unit: v.unit,
          referenceRange: v.referenceRange ?? null,
          suspicious: isSuspiciousValue(v.testCode, v.value),
          lowConfidence: false,
          confirmed: true,
        })),
      });
      await tx.report.update({
        where: { id },
        data: { status: "CONFIRMED" },
      });
    });

    const analysis = await runReportAnalysis(id, userId);

    return NextResponse.json({
      ok: true,
      reportId: id,
      status: "ANALYSED",
      overallBand: analysis.overallBand,
    });
  },
  getSessionUserId,
);
