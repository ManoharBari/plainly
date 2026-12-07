import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockCompose, mockUserFindUnique, mockSessionCreate, mockAuditCreate } = vi.hoisted(() => ({
  mockCompose: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockSessionCreate: vi.fn(),
  mockAuditCreate: vi.fn(),
}));

vi.mock("@plainly/ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@plainly/ai")>();
  return {
    ...actual,
    SymptomComposerService: vi.fn().mockImplementation(() => ({
      compose: mockCompose,
    })),
  };
});

vi.mock("@plainly/db", () => ({
  prisma: {
    consent: { findUnique: vi.fn().mockResolvedValue({ revokedAt: null }) },
    user: { findUnique: mockUserFindUnique },
    symptomSession: { create: mockSessionCreate },
    auditLog: { create: mockAuditCreate },
    knowledgeItem: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: vi.fn().mockResolvedValue("user_1"),
}));

import { POST as postSymptomSession } from "@/app/api/symptoms/session/route";

describe("Symptom session emergency short-circuit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindUnique.mockResolvedValue({
      language: "en",
      healthProfile: { conditions: [], medications: [], allergies: [] },
      reports: [],
    });
    mockSessionCreate.mockResolvedValue({ id: "sess_1" });
    mockAuditCreate.mockResolvedValue({});
  });

  it("never invokes LLM when red-flag emergency is detected", async () => {
    const req = new Request("http://localhost/api/symptoms/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symptomText: "I have severe chest pain and cannot breathe",
        durationDays: 0,
        severity: 9,
        hasFever: false,
      }),
    });

    const res = await postSymptomSession(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { isEmergency: boolean; urgency: string };
    expect(body.isEmergency).toBe(true);
    expect(body.urgency).toBe("EMERGENCY");
    expect(mockCompose).not.toHaveBeenCalled();
  });
});
