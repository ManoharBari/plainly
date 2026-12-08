import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth/session";

export const LOCATION_COOKIE_NAME = "plainly_location";

const LocationPayloadSchema = z
  .object({
    city: z.string().trim().min(1).max(80).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine(
    (val) => Boolean(val.city) || (typeof val.lat === "number" && typeof val.lng === "number"),
    { message: "Either city or coordinates must be provided" },
  );

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCATION_COOKIE_NAME)?.value;
  if (!raw) {
    return NextResponse.json({ location: null });
  }

  try {
    const parsed = LocationPayloadSchema.safeParse(JSON.parse(raw));
    return NextResponse.json({ location: parsed.success ? parsed.data : null });
  } catch {
    return NextResponse.json({ location: null });
  }
}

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

  const parsed = LocationPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true, location: parsed.data });
  response.cookies.set(LOCATION_COOKIE_NAME, JSON.stringify(parsed.data), {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
