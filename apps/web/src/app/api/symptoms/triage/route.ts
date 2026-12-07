import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@plainly/db";
import { checkRedFlags } from "@plainly/rules";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { recordAuditLog } from "@/lib/audit";

const TriageRequestSchema = z.object({
  text: z.string().trim().min(1).max(2000),
});

export async function POST(req: Request): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "symptom_assistant");
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = TriageRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      healthProfile: { select: { conditions: true, medications: true } },
      reports: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          analyses: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { overallBand: true },
          },
        },
      },
    },
  });

  const latestBand = user?.reports[0]?.analyses[0]?.overallBand ?? null;
  const result = checkRedFlags(
    parsed.data.text,
    {
      conditions: user?.healthProfile?.conditions ?? [],
      medications: user?.healthProfile?.medications ?? [],
      latestAnalysisBand: latestBand,
    },
    [],
  );

  // Log ONLY the event type, never the raw symptom text
  await recordAuditLog({
    userId,
    action: result.isEmergency ? "SYMPTOM_RED_FLAG_TRIGGERED" : "SYMPTOM_TRIAGE_CLEAR",
    resource: "symptom_sessions",
  });

  return NextResponse.json({
    isEmergency: result.isEmergency,
    matches: result.matches.map((m) => ({ ruleId: m.ruleId, category: m.category, action: m.action })),
  });
}
