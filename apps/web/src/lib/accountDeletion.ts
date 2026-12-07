import { prisma } from "@plainly/db";
import { getObjectStorage } from "@plainly/storage";
import { getSupabaseAdminClient } from "./supabase";

/**
 * Deletes the user and all associated records (HealthProfile, Consent,
 * AuditLog, Report, SymptomSession, etc.) inside a single transaction,
 * removes their Supabase Auth account if configured, and deletes
 * any stored files directly from Supabase Storage.
 */
export async function deleteUserAccountData(userId: string): Promise<void> {
  const userRecord = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      supabaseUserId: true,
      reports: {
        where: { storageKey: { not: null } },
        select: { storageKey: true },
      },
    },
  });

  const storageKeys =
    userRecord?.reports
      .map((r) => r.storageKey)
      .filter((k): k is string => Boolean(k)) ?? [];

  await prisma.$transaction(async (tx) => {
    await tx.auditLog.deleteMany({ where: { userId } });
    await tx.consent.deleteMany({ where: { userId } });
    await tx.healthProfile.deleteMany({ where: { userId } });
    await tx.report.deleteMany({ where: { userId } });
    await tx.symptomSession.deleteMany({ where: { userId } });
    await tx.user.deleteMany({ where: { id: userId } });
  });

  if (storageKeys.length > 0) {
    const storage = getObjectStorage();
    await Promise.all(
      storageKeys.map((key) =>
        storage.deleteObject(key).catch((err: unknown) => {
          console.warn("[storage] Failed to delete file:", (err as Error).message);
        }),
      ),
    );
  }

  if (userRecord?.supabaseUserId) {
    const supabaseAdmin = getSupabaseAdminClient();
    if (supabaseAdmin) {
      await supabaseAdmin.auth.admin
        .deleteUser(userRecord.supabaseUserId)
        .catch((err: unknown) => {
          console.warn("[auth] Failed to delete Supabase Auth user:", (err as Error).message);
        });
    }
  }
}
