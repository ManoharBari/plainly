import { NextResponse } from "next/server";
import { LanguageSchema } from "@plainly/shared";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const locale = (body as { locale?: unknown })?.locale;
  const parsed = LanguageSchema.safeParse(locale);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_LOCALE" }, { status: 400 });
  }

  const userId = await getSessionUserId();
  if (userId) {
    await prisma.user
      .update({
        where: { id: userId },
        data: { language: parsed.data },
      })
      .catch(() => undefined);
  }

  const response = NextResponse.json({ ok: true, locale: parsed.data });
  response.cookies.set("NEXT_LOCALE", parsed.data, {
    path: "/",
    sameSite: "lax",
    maxAge: 365 * 24 * 60 * 60,
  });
  return response;
}
