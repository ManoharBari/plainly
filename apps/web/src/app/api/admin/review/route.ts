import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@plainly/db";
import { loadDefaultRuleSet } from "@plainly/rules";

function isAuthorizedAdmin(req: Request): boolean {
  const configured = process.env.ADMIN_REVIEW_KEY;
  const expected =
    configured && configured.length > 0
      ? configured
      : process.env.NODE_ENV === "production"
        ? null
        : "dev-admin-review-key";
  if (!expected) return false;
  const provided = req.headers.get("x-admin-key");
  return provided === expected;
}

const ReviewUpdateSchema = z.object({
  id: z.string().min(1),
  reviewStatus: z.enum(["approved", "rejected", "pending_review"]),
  reviewer: z.string().trim().min(2).max(100),
});

export async function GET(req: Request): Promise<NextResponse> {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const [knowledgeItems, auditLogs] = await Promise.all([
    prisma.knowledgeItem.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        slug: true,
        tags: true,
        isHerbal: true,
        remedyText: true,
        contraindications: true,
        source: true,
        reviewer: true,
        reviewStatus: true,
        updatedAt: true,
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { timestamp: "desc" },
      take: 50,
      select: {
        id: true,
        userId: true,
        action: true,
        resource: true,
        timestamp: true,
      },
    }),
  ]);

  const ruleSet = loadDefaultRuleSet();

  return NextResponse.json({
    knowledgeItems,
    ruleSet: {
      version: ruleSet.version,
      reviewStatus: ruleSet.reviewStatus,
      ruleCount: ruleSet.rules.length,
    },
    auditLogs: auditLogs.map((l) => ({
      ...l,
      timestamp: l.timestamp.toISOString(),
    })),
  });
}

export async function POST(req: Request): Promise<NextResponse> {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = ReviewUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const updated = await prisma.knowledgeItem.update({
    where: { id: parsed.data.id },
    data: {
      reviewStatus: parsed.data.reviewStatus,
      reviewer: parsed.data.reviewer,
    },
    select: {
      id: true,
      slug: true,
      reviewStatus: true,
      reviewer: true,
    },
  });

  return NextResponse.json({ ok: true, item: updated });
}
