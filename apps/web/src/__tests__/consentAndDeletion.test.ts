import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockConsentFindUnique,
  mockUserFindUnique,
  mockSessionUserId,
  mockDeleteObject,
  mockAuditCreate,
  mockTx,
} = vi.hoisted(() => ({
  mockConsentFindUnique: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockSessionUserId: vi.fn(),
  mockDeleteObject: vi.fn(),
  mockAuditCreate: vi.fn(),
  mockTx: {
    auditLog: { deleteMany: vi.fn() },
    consent: { deleteMany: vi.fn() },
    healthProfile: { deleteMany: vi.fn() },
    report: { deleteMany: vi.fn() },
    symptomSession: { deleteMany: vi.fn() },
    user: { deleteMany: vi.fn() },
  },
}));

vi.mock("@plainly/db", () => ({
  prisma: {
    user: {
      findUnique: mockUserFindUnique,
    },
    consent: {
      findUnique: mockConsentFindUnique,
    },
    auditLog: {
      create: mockAuditCreate,
    },
    $transaction: async (cb: (tx: typeof mockTx) => Promise<void>) => cb(mockTx),
  },
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: mockSessionUserId,
  SESSION_COOKIE_NAME: "plainly_session",
  sessionCookieOptions: () => ({ httpOnly: true, path: "/", maxAge: 0 }),
}));

vi.mock("@plainly/storage", () => ({
  getObjectStorage: () => ({
    deleteObject: mockDeleteObject,
  }),
}));

import { GET as getReports } from "@/app/api/reports/route";
import { GET as getSymptoms } from "@/app/api/symptoms/route";
import { deleteUserAccountData } from "@/lib/accountDeletion";

describe("Consent gate and Delete My Data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditCreate.mockResolvedValue({});
    mockDeleteObject.mockResolvedValue(undefined);
  });

  it("blocks /api/reports when process_reports consent is missing or revoked", async () => {
    mockSessionUserId.mockResolvedValue("user_1");
    mockConsentFindUnique.mockResolvedValue(null);

    const resMissing = await getReports(new Request("http://localhost/api/reports"), {});
    expect(resMissing.status).toBe(403);
    const bodyMissing = (await resMissing.json()) as { error: string; purpose: string };
    expect(bodyMissing.error).toBe("CONSENT_REQUIRED");
    expect(bodyMissing.purpose).toBe("process_reports");

    mockConsentFindUnique.mockResolvedValue({ revokedAt: new Date() });
    const resRevoked = await getReports(new Request("http://localhost/api/reports"), {});
    expect(resRevoked.status).toBe(403);
  });

  it("allows /api/symptoms when symptom_assistant consent is active", async () => {
    mockSessionUserId.mockResolvedValue("user_1");
    mockConsentFindUnique.mockResolvedValue({ revokedAt: null });

    const res = await getSymptoms(new Request("http://localhost/api/symptoms"), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; module: string };
    expect(body.ok).toBe(true);
    expect(body.module).toBe("symptoms");
  });

  it("deletes all user rows in a transaction and deletes stored files from Supabase Storage", async () => {
    mockUserFindUnique.mockResolvedValue({
      supabaseUserId: null,
      reports: [{ storageKey: "reports/user_to_delete/file1.png.enc" }],
    });

    await deleteUserAccountData("user_to_delete");

    expect(mockTx.auditLog.deleteMany).toHaveBeenCalledWith({ where: { userId: "user_to_delete" } });
    expect(mockTx.consent.deleteMany).toHaveBeenCalledWith({ where: { userId: "user_to_delete" } });
    expect(mockTx.healthProfile.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_to_delete" },
    });
    expect(mockTx.report.deleteMany).toHaveBeenCalledWith({ where: { userId: "user_to_delete" } });
    expect(mockTx.symptomSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_to_delete" },
    });
    expect(mockTx.user.deleteMany).toHaveBeenCalledWith({ where: { id: "user_to_delete" } });
    expect(mockDeleteObject).toHaveBeenCalledWith("reports/user_to_delete/file1.png.enc");
  });
});
