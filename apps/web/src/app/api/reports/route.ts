import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";

export const GET = withAuditLog(
  "REPORTS_ACCESS",
  "reports",
  async (_req, _ctx, userId) => {
    const blocked = await requireConsent(userId, "process_reports");
    if (blocked) return blocked;

    return NextResponse.json({
      ok: true,
      module: "reports",
      status: "coming_in_module_2",
      reports: [],
    });
  },
  getSessionUserId,
);

export const POST = withAuditLog(
  "REPORTS_SUBMIT_STUB",
  "reports",
  async (_req, _ctx, userId) => {
    const blocked = await requireConsent(userId, "process_reports");
    if (blocked) return blocked;

    return NextResponse.json(
      { error: "NOT_IMPLEMENTED", message: "Report upload will be added in Module 2." },
      { status: 501 },
    );
  },
  getSessionUserId,
);
