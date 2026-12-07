import { prisma } from "@plainly/db";
import type { ConsentPurpose } from "@plainly/shared";
import { NextResponse } from "next/server";

export const ALL_CONSENT_PURPOSES: readonly ConsentPurpose[] = [
  "process_reports",
  "symptom_assistant",
  "share_with_llm_provider",
] as const;

export interface ConsentStatus {
  purpose: ConsentPurpose;
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
}

export async function getUserConsents(userId: string): Promise<ConsentStatus[]> {
  const rows = await prisma.consent.findMany({
    where: { userId },
  });

  const byPurpose = new Map(rows.map((r) => [r.purpose, r]));

  return ALL_CONSENT_PURPOSES.map((purpose) => {
    const row = byPurpose.get(purpose);
    if (!row) {
      return {
        purpose,
        granted: false,
        grantedAt: null,
        revokedAt: null,
      };
    }
    return {
      purpose,
      granted: row.revokedAt === null,
      grantedAt: row.grantedAt.toISOString(),
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    };
  });
}

export async function hasActiveConsent(
  userId: string,
  purpose: ConsentPurpose,
): Promise<boolean> {
  const record = await prisma.consent.findUnique({
    where: {
      userId_purpose: { userId, purpose },
    },
    select: { revokedAt: true },
  });
  return record !== null && record.revokedAt === null;
}

export async function requireConsent(
  userId: string,
  purpose: ConsentPurpose,
): Promise<NextResponse | null> {
  const active = await hasActiveConsent(userId, purpose);
  if (!active) {
    return NextResponse.json(
      {
        error: "CONSENT_REQUIRED",
        purpose,
        message: `Active consent for "${purpose}" is required before accessing this resource.`,
      },
      { status: 403 },
    );
  }
  return null;
}
