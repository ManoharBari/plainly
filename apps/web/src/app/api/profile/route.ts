import { NextResponse } from "next/server";
import { HealthProfileInputSchema } from "@plainly/shared";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { getUserConsents } from "@/lib/consent";
import { withAuditLog } from "@/lib/audit";

export const GET = withAuditLog(
  "PROFILE_READ",
  "health_profile",
  async (_req, _ctx, userId) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        language: true,
        dob: true,
        sex: true,
        createdAt: true,
        healthProfile: {
          select: {
            conditions: true,
            medications: true,
            allergies: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
    }

    const consents = await getUserConsents(userId);

    return NextResponse.json({
      user: {
        id: user.id,
        language: user.language,
        dob: user.dob ? user.dob.toISOString().slice(0, 10) : null,
        sex: user.sex,
        createdAt: user.createdAt.toISOString(),
      },
      profile: user.healthProfile ?? {
        conditions: [],
        medications: [],
        allergies: [],
      },
      consents,
    });
  },
  getSessionUserId,
);

export const PUT = withAuditLog(
  "PROFILE_UPDATE",
  "health_profile",
  async (req, _ctx, userId) => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    }

    const parsed = HealthProfileInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { dob, sex, language, conditions, medications, allergies } = parsed.data;

    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          ...(language !== undefined ? { language } : {}),
          ...(sex !== undefined ? { sex } : {}),
          ...(dob !== undefined ? { dob: dob ? new Date(`${dob}T00:00:00.000Z`) : null } : {}),
        },
        select: {
          id: true,
          language: true,
          dob: true,
          sex: true,
        },
      });

      const profile = await tx.healthProfile.upsert({
        where: { userId },
        update: { conditions, medications, allergies },
        create: { userId, conditions, medications, allergies },
        select: {
          conditions: true,
          medications: true,
          allergies: true,
        },
      });

      return { user, profile };
    });

    const response = NextResponse.json({
      ok: true,
      user: {
        id: updatedUser.user.id,
        language: updatedUser.user.language,
        dob: updatedUser.user.dob ? updatedUser.user.dob.toISOString().slice(0, 10) : null,
        sex: updatedUser.user.sex,
      },
      profile: updatedUser.profile,
    });

    if (language) {
      response.cookies.set("NEXT_LOCALE", language, {
        path: "/",
        sameSite: "lax",
        maxAge: 365 * 24 * 60 * 60,
      });
    }

    return response;
  },
  getSessionUserId,
);
