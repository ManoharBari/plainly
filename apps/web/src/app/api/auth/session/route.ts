import { NextResponse } from "next/server";
import { OAuthSessionSchema } from "@plainly/shared";
import { getSupabaseAuthClient } from "@/lib/supabase";
import { issueSessionForSupabaseUser } from "@/lib/auth/upsertUserSession";

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = OAuthSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAuthClient();
    const { data, error } = await supabase.auth.getUser(parsed.data.accessToken);

    if (error || !data.user) {
      return NextResponse.json({ error: "INVALID_OAUTH_SESSION" }, { status: 401 });
    }

    return await issueSessionForSupabaseUser(data.user.id, "AUTH_GOOGLE_LOGIN");
  } catch (err) {
    const errObj = err as { name?: string; code?: string; message?: string };
    console.error("[auth/session] Failed to establish session:", err);
    const detail = [errObj?.name, errObj?.code].filter(Boolean).join(" ") || "INTERNAL_ERROR";
    return NextResponse.json(
      { error: "SESSION_ESTABLISH_FAILED", detail },
      { status: 500 },
    );
  }
}
