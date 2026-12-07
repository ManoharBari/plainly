import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { recordAuditLog } from "@/lib/audit";
import { resolveElevenLabsAgentId } from "@/lib/elevenlabsAgent";

function deriveAgeGroup(dob: Date | null): "young_adult" | "adult" | "older_adult" | "unknown" {
  if (!dob) return "unknown";
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  if (age < 30) return "young_adult";
  if (age >= 60) return "older_adult";
  return "adult";
}

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "share_with_llm_provider");
  if (blocked) return blocked;

  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "ELEVENLABS_NOT_CONFIGURED",
        message: "ELEVENLABS_API_KEY must be configured on the server.",
      },
      { status: 503 },
    );
  }

  let agentId: string;
  try {
    agentId = await resolveElevenLabsAgentId(apiKey);
  } catch (err) {
    return NextResponse.json(
      {
        error: "ELEVENLABS_NOT_CONFIGURED",
        message: (err as Error).message,
      },
      { status: 503 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      language: true,
      dob: true,
      sex: true,
      reports: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          analyses: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { overallBand: true },
          },
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
  }

  const elResponse = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`,
    {
      method: "GET",
      headers: {
        "xi-api-key": apiKey,
      },
    },
  );

  if (!elResponse.ok) {
    return NextResponse.json(
      { error: "ELEVENLABS_SIGNED_URL_FAILED", status: elResponse.status },
      { status: 502 },
    );
  }

  const elData = (await elResponse.json()) as { signed_url?: string };
  if (!elData.signed_url) {
    return NextResponse.json({ error: "ELEVENLABS_EMPTY_SIGNED_URL" }, { status: 502 });
  }

  await recordAuditLog({
    userId,
    action: "VOICE_SESSION_STARTED",
    resource: "voice_agent",
  });

  const latestBand = user.reports[0]?.analyses[0]?.overallBand ?? "NONE";

  // Strictly de-identified dynamic variables (zero PII)
  return NextResponse.json({
    signedUrl: elData.signed_url,
    dynamicVariables: {
      language: user.language,
      age_group: deriveAgeGroup(user.dob),
      sex: user.sex ?? "prefer_not_to_say",
      latest_overall_band: latestBand,
      has_recent_report: latestBand !== "NONE",
    },
  });
}
