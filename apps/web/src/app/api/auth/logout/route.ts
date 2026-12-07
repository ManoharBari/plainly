import { NextResponse } from "next/server";
import { getSessionUserId, SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/auth/session";
import { recordAuditLog } from "@/lib/audit";

export async function POST(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (userId) {
    await recordAuditLog({
      userId,
      action: "AUTH_LOGOUT",
      resource: "session",
    }).catch(() => undefined);
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", sessionCookieOptions(0));
  return response;
}
