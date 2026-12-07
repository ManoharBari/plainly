import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "./session";
import { recordAuditLog } from "@/lib/audit";

/**
 * Upserts a Plainly User by `supabaseUserId` (never storing raw email or name),
 * records an audit event, and returns a response with the `httpOnly` session cookie.
 */
export async function issueSessionForSupabaseUser(
  supabaseUserId: string,
  auditAction: "AUTH_LOGIN" | "AUTH_SIGNUP" | "AUTH_GOOGLE_LOGIN",
): Promise<NextResponse> {
  const user = await prisma.user.upsert({
    where: { supabaseUserId },
    update: {},
    create: {
      supabaseUserId,
      language: "en",
      healthProfile: {
        create: {
          conditions: [],
          medications: [],
          allergies: [],
        },
      },
    },
    select: {
      id: true,
      language: true,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: auditAction,
    resource: "session",
  });

  const token = createSessionToken(user.id);
  const response = NextResponse.json({
    ok: true,
    user: { id: user.id, language: user.language },
  });
  response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  return response;
}
