import { NextResponse } from "next/server";
import { EmailPasswordSchema } from "@plainly/shared";
import { getSupabaseAuthClient } from "@/lib/supabase";
import { issueSessionForSupabaseUser } from "@/lib/auth/upsertUserSession";

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = EmailPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAuthClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: "SIGNUP_FAILED", message: error?.message ?? "Could not create account" },
      { status: 400 },
    );
  }

  if (!data.session) {
    return NextResponse.json({
      ok: true,
      needsEmailConfirmation: true,
    });
  }

  return issueSessionForSupabaseUser(data.user.id, "AUTH_SIGNUP");
}
