import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";

export const GET = withAuditLog(
  "SYMPTOMS_ACCESS",
  "symptom_sessions",
  async (_req, _ctx, userId) => {
    const blocked = await requireConsent(userId, "symptom_assistant");
    if (blocked) return blocked;

    return NextResponse.json({
      ok: true,
      module: "symptoms",
      status: "coming_in_module_3",
      sessions: [],
    });
  },
  getSessionUserId,
);

export const POST = withAuditLog(
  "SYMPTOMS_SUBMIT_STUB",
  "symptom_sessions",
  async (_req, _ctx, userId) => {
    const blocked = await requireConsent(userId, "symptom_assistant");
    if (blocked) return blocked;

    return NextResponse.json(
      { error: "NOT_IMPLEMENTED", message: "Symptom assistant will be added in Module 3." },
      { status: 501 },
    );
  },
  getSessionUserId,
);
