import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import {
  encryptBuffer,
  stripImageMetadata,
  validateReportFile,
} from "@plainly/shared";
import { getObjectStorage } from "@plainly/storage";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";
import { runReportExtraction } from "@/lib/pipelines/reportPipeline";

export const maxDuration = 60;

export const POST = withAuditLog(
  "REPORT_UPLOAD",
  "reports",
  async (req, _ctx, userId) => {
    const blocked = await requireConsent(userId, "process_reports");
    if (blocked) return blocked;

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "INVALID_MULTIPART_FORM" }, { status: 400 });
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "FILE_REQUIRED" }, { status: 400 });
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const validation = validateReportFile(rawBuffer);
    if (!validation.ok) {
      const status = validation.reason === "FILE_TOO_LARGE" ? 413 : 400;
      return NextResponse.json({ error: validation.reason }, { status });
    }

    const strippedBuffer = stripImageMetadata(rawBuffer, validation.mimeType);
    const encryptedBuffer = encryptBuffer(strippedBuffer);

    const ext =
      validation.mimeType === "application/pdf"
        ? "pdf"
        : validation.mimeType === "image/png"
          ? "png"
          : "jpg";
    const storageKey = `reports/${userId}/${randomUUID()}.${ext}.enc`;

    const storage = getObjectStorage();
    await storage.putObject(storageKey, encryptedBuffer, "application/octet-stream");

    const report = await prisma.report.create({
      data: {
        userId,
        status: "UPLOADED",
        storageKey,
        mimeType: validation.mimeType,
        originalSize: validation.size,
      },
      select: { id: true, status: true },
    });

    const extraction = await runReportExtraction(report.id);

    return NextResponse.json(
      { ok: true, reportId: report.id, status: extraction.status },
      { status: 201 },
    );
  },
  getSessionUserId,
);
