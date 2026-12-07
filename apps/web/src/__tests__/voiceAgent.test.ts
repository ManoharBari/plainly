import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockGetSessionUserId, mockConsentFindUnique, mockUserFindUnique, mockAuditCreate } =
  vi.hoisted(() => ({
    mockGetSessionUserId: vi.fn(),
    mockConsentFindUnique: vi.fn(),
    mockUserFindUnique: vi.fn(),
    mockAuditCreate: vi.fn(),
  }));

vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: mockGetSessionUserId,
}));

vi.mock("@plainly/db", () => ({
  prisma: {
    consent: { findUnique: mockConsentFindUnique },
    user: { findUnique: mockUserFindUnique },
    auditLog: { create: mockAuditCreate },
    knowledgeItem: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

import { GET as getSignedUrl } from "@/app/api/voice/signed-url/route";
import { GET as getVoiceContext } from "@/app/api/voice/context/route";

describe("ElevenLabs Voice Agent APIs", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ELEVENLABS_API_KEY = "test_el_key";
    process.env.ELEVENLABS_AGENT_ID = "test_agent_123";
    mockAuditCreate.mockResolvedValue({});
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetSessionUserId.mockResolvedValue(null);
    const res = await getSignedUrl();
    expect(res.status).toBe(401);
  });

  it("returns 403 when share_with_llm_provider consent is missing", async () => {
    mockGetSessionUserId.mockResolvedValue("user_1");
    mockConsentFindUnique.mockResolvedValue(null);

    const res = await getSignedUrl();
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string; purpose: string };
    expect(body.error).toBe("CONSENT_REQUIRED");
    expect(body.purpose).toBe("share_with_llm_provider");
  });

  it("fetches signedUrl from ElevenLabs, strips PII, and logs audit event", async () => {
    mockGetSessionUserId.mockResolvedValue("user_1");
    mockConsentFindUnique.mockResolvedValue({ revokedAt: null });
    mockUserFindUnique.mockResolvedValue({
      language: "hi",
      dob: new Date("1988-03-15T00:00:00Z"),
      sex: "female",
      reports: [{ analyses: [{ overallBand: "WATCH" }] }],
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ signed_url: "wss://api.elevenlabs.io/v1/convai/signed/abc" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getSignedUrl();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      signedUrl: string;
      dynamicVariables: Record<string, unknown>;
    };

    expect(body.signedUrl).toBe("wss://api.elevenlabs.io/v1/convai/signed/abc");
    expect(body.dynamicVariables.language).toBe("hi");
    expect(body.dynamicVariables.latest_overall_band).toBe("WATCH");
    expect(body.dynamicVariables.phone).toBeUndefined();
    expect(body.dynamicVariables.name).toBeUndefined();

    expect(mockAuditCreate).toHaveBeenCalledWith({
      data: {
        userId: "user_1",
        action: "VOICE_SESSION_STARTED",
        resource: "voice_agent",
      },
    });
  });

  it("returns de-identified report context when consents are active", async () => {
    mockGetSessionUserId.mockResolvedValue("user_1");
    mockConsentFindUnique.mockResolvedValue({ revokedAt: null });
    mockUserFindUnique.mockResolvedValue({
      language: "en",
      healthProfile: { conditions: [], medications: [], allergies: [] },
      reports: [
        {
          reportDate: "2026-12-01",
          analyses: [
            {
              overallBand: "NORMAL",
              ruleSetVersion: "1.0.0",
              payloadJson: {
                explanation: {
                  summary: "Your sugar is 94 mg/dL.",
                  questionsForDoctor: ["When should I test again?"],
                },
                classifications: [
                  { testCode: "FASTING_GLUCOSE", value: 94, unit: "mg/dL", band: "NORMAL" },
                ],
              },
            },
          ],
        },
      ],
    });

    const res = await getVoiceContext();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      language: string;
      latestReport: { overallBand: string; summary: string };
    };
    expect(body.language).toBe("en");
    expect(body.latestReport.overallBand).toBe("NORMAL");
  });
});
