import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, type Prisma } from "@plainly/db";
import {
  checkRedFlags,
  classifyIntakeUrgency,
  extractContextTags,
  filterContraindicatedRemedies,
  matchRelatedDoctors,
  type KnowledgeItemCandidate,
  type UserLocation,
} from "@plainly/rules";
import { SymptomComposerService } from "@plainly/ai";
import type { Language } from "@plainly/shared";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";
import { recordAuditLog } from "@/lib/audit";
import { LOCATION_COOKIE_NAME } from "@/app/api/location/route";

const LocationSchema = z.object({
  city: z.string().trim().min(1).max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const SymptomSessionInputSchema = z.object({
  symptomText: z.string().trim().min(1).max(2000),
  durationDays: z.number().min(0).max(365),
  severity: z.number().int().min(1).max(10),
  hasFever: z.boolean(),
  currentMedicines: z.array(z.string().trim().min(1)).max(30).optional(),
  pregnant: z.boolean().optional(),
  recentReadingNote: z.string().trim().max(200).optional(),
  location: LocationSchema.optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "symptom_assistant");
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = SymptomSessionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const intake = parsed.data;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      language: true,
      sex: true,
      healthProfile: {
        select: { conditions: true, medications: true, allergies: true },
      },
      reports: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          analyses: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { overallBand: true, payloadJson: true },
          },
        },
      },
    },
  });

  const profileMeds = intake.currentMedicines ?? user?.healthProfile?.medications ?? [];
  const profileConditions = user?.healthProfile?.conditions ?? [];
  const profileAllergies = user?.healthProfile?.allergies ?? [];
  const latestAnalysis = user?.reports[0]?.analyses[0];
  const latestBand = latestAnalysis?.overallBand ?? null;
  const latestPayload = (latestAnalysis?.payloadJson ?? {}) as {
    classifications?: Array<{ testCode: string; band: string }>;
  };
  const abnormalTestCodes = (latestPayload.classifications ?? [])
    .filter((c) => c.band !== "NORMAL" && c.band !== "UNSUPPORTED")
    .map((c) => c.testCode);

  // 1. Red-flag check ALWAYS runs before any AI call
  const redFlags = checkRedFlags(
    intake.symptomText,
    {
      conditions: profileConditions,
      medications: profileMeds,
      latestAnalysisBand: latestBand,
    },
    [],
  );

  if (redFlags.isEmergency) {
    const session = await prisma.symptomSession.create({
      data: {
        userId,
        triageUrgency: "EMERGENCY",
        isEmergency: true,
        matchedRuleIds: redFlags.matches.map((m) => m.ruleId),
        intakeJson: {
          durationDays: intake.durationDays,
          severity: intake.severity,
          hasFever: intake.hasFever,
        } as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    await recordAuditLog({
      userId,
      action: "SYMPTOM_EMERGENCY_ESCALATION",
      resource: "symptom_sessions",
    });

    return NextResponse.json({
      sessionId: session.id,
      isEmergency: true,
      urgency: "EMERGENCY",
      demoMode: false,
      hasPendingReviewContent: false,
      result: null,
    });
  }

  // 2. Deterministic intake urgency
  const isPregnant = user?.sex === "male" ? false : Boolean(intake.pregnant);
  const urgency = classifyIntakeUrgency({
    durationDays: intake.durationDays,
    severity: intake.severity,
    hasFever: intake.hasFever,
    currentMedicines: profileMeds,
    pregnant: isPregnant,
    recentReadingNote: intake.recentReadingNote,
  });

  const demoMode = process.env.DEMO_MODE === "true";
  const lang = (user?.language ?? "en") as Language;
  const contextTags = extractContextTags({
    symptomText: intake.symptomText,
    conditions: profileConditions,
    abnormalTestCodes,
  });
  let userLocation: UserLocation | null = intake.location ?? null;
  if (!userLocation) {
    const cookieStore = await cookies();
    const rawLoc = cookieStore.get(LOCATION_COOKIE_NAME)?.value;
    if (rawLoc) {
      try {
        const parsedLoc = LocationSchema.safeParse(JSON.parse(rawLoc));
        if (parsedLoc.success) userLocation = parsedLoc.data;
      } catch {
        // Ignore invalid cookie
      }
    }
  }

  const relatedDoctors = matchRelatedDoctors(contextTags, 3, userLocation);

  let selectedItems: KnowledgeItemCandidate[] = [];
  if (urgency === "LOW") {
    const allowedStatuses = demoMode ? ["approved", "pending_review"] : ["approved"];
    const dbItems = await prisma.knowledgeItem.findMany({
      where: {
        reviewStatus: { in: allowedStatuses },
      },
      take: 20,
      orderBy: { createdAt: "asc" },
    });

    const candidates: KnowledgeItemCandidate[] = dbItems.map((row) => ({
      id: row.id,
      slug: row.slug,
      tags: row.tags,
      isHerbal: row.isHerbal,
      remedyText: (row.remedyText ?? {}) as Record<string, string>,
      contraindications: (row.contraindications ?? {}) as KnowledgeItemCandidate["contraindications"],
      source: row.source,
      reviewStatus: row.reviewStatus,
    }));

    const filtered = filterContraindicatedRemedies(
      candidates,
      {
        conditions: profileConditions,
        medications: profileMeds,
        allergies: profileAllergies,
        pregnant: isPregnant,
      },
      { demoMode },
    );

    const tagSet = new Set(contextTags);
    selectedItems = filtered
      .sort((a, b) => {
        const scoreA = a.tags.filter((t) => tagSet.has(t)).length;
        const scoreB = b.tags.filter((t) => tagSet.has(t)).length;
        return scoreB - scoreA;
      })
      .slice(0, 4);
  }

  const composer = new SymptomComposerService();
  const composed = await composer.compose({
    language: lang,
    urgency,
    approvedItems: selectedItems.map((item) => ({
      slug: item.slug,
      text: item.remedyText[lang] ?? item.remedyText.en ?? item.slug,
    })),
  });

  const hasPendingReviewContent = selectedItems.some(
    (item) => item.reviewStatus === "pending_review",
  );

  const session = await prisma.symptomSession.create({
    data: {
      userId,
      triageUrgency: urgency,
      isEmergency: false,
      matchedRuleIds: [],
      intakeJson: {
        durationDays: intake.durationDays,
        severity: intake.severity,
        hasFever: intake.hasFever,
        pregnant: Boolean(intake.pregnant),
      } as Prisma.InputJsonValue,
      responseJson: JSON.parse(JSON.stringify(composed.output)) as Prisma.InputJsonValue,
      remedies: {
        create: selectedItems.map((item) => ({
          knowledgeItemId: item.id,
        })),
      },
    },
    select: { id: true },
  });

  await recordAuditLog({
    userId,
    action: `SYMPTOM_SESSION_${urgency}`,
    resource: "symptom_sessions",
  });

  return NextResponse.json({
    sessionId: session.id,
    isEmergency: false,
    urgency,
    demoMode,
    hasPendingReviewContent,
    contextSummary: {
      usedProfileContext: profileConditions.length > 0 || profileMeds.length > 0,
      abnormalTestsCount: abnormalTestCodes.length,
    },
    relatedDoctors,
    result: composed.output,
  });
}
