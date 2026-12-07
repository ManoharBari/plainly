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

  const supabase = getSupabaseAuthClient();
  const { data, error } = await supabase.auth.getUser(parsed.data.accessToken);

  if (error || !data.user) {
    return NextResponse.json({ error: "INVALID_OAUTH_SESSION" }, { status: 401 });
  }

  return issueSessionForSupabaseUser(data.user.id, "AUTH_GOOGLE_LOGIN");
}
