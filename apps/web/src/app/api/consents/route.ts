import { NextResponse } from "next/server";
import { ConsentUpdateSchema } from "@plainly/shared";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { getUserConsents } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";

export const GET = withAuditLog(
  "CONSENT_READ",
  "consent",
  async (_req, _ctx, userId) => {
    const consents = await getUserConsents(userId);
    return NextResponse.json({ consents });
  },
  getSessionUserId,
);

export async function POST(req: Request): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = ConsentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { purpose, granted } = parsed.data;
  const now = new Date();

  await prisma.consent.upsert({
    where: {
      userId_purpose: { userId, purpose },
    },
    update: granted
      ? { grantedAt: now, revokedAt: null }
      : { revokedAt: now },
    create: {
      userId,
      purpose,
      grantedAt: now,
      revokedAt: granted ? null : now,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId,
      action: granted ? "CONSENT_GRANTED" : "CONSENT_REVOKED",
      resource: `consent:${purpose}`,
    },
  });

  const consents = await getUserConsents(userId);
  return NextResponse.json({ ok: true, consents });
}
