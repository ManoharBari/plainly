import { NextResponse } from "next/server";
import { getSessionUserId, SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/auth/session";
import { deleteUserAccountData } from "@/lib/accountDeletion";

export async function DELETE(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  await deleteUserAccountData(userId);

  const response = NextResponse.json({
    ok: true,
    deleted: true,
  });
  response.cookies.set(SESSION_COOKIE_NAME, "", sessionCookieOptions(0));
  return response;
}
