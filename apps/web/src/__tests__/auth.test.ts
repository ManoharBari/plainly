import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockSignInWithPassword,
  mockSignUp,
  mockGetUser,
  mockUserUpsert,
  mockAuditCreate,
} = vi.hoisted(() => ({
  mockSignInWithPassword: vi.fn(),
  mockSignUp: vi.fn(),
  mockGetUser: vi.fn(),
  mockUserUpsert: vi.fn(),
  mockAuditCreate: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseAuthClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      getUser: mockGetUser,
    },
  }),
}));

vi.mock("@plainly/db", () => ({
  prisma: {
    user: { upsert: mockUserUpsert },
    auditLog: { create: mockAuditCreate },
  },
}));

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as signupPost } from "@/app/api/auth/signup/route";
import { POST as oauthSessionPost } from "@/app/api/auth/session/route";

describe("Email/Password and Google OAuth authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuditCreate.mockResolvedValue({});
  });

  it("rejects invalid email/password login with 401", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });

    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com", password: "wrongpassword" }),
    });

    const res = await loginPost(req);
    expect(res.status).toBe(401);
  });

  it("logs in with email/password, upserts User by supabaseUserId, and sets httpOnly cookie", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: { id: "sb_user_123" } },
      error: null,
    });
    mockUserUpsert.mockResolvedValue({ id: "user_1", language: "en" });

    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com", password: "password123" }),
    });

    const res = await loginPost(req);
    expect(res.status).toBe(200);
    expect(mockUserUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { supabaseUserId: "sb_user_123" },
      }),
    );
    expect(res.headers.get("set-cookie")).toContain("plainly_session=");
  });

  it("handles signup when email confirmation is required", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: { id: "sb_user_new" }, session: null },
      error: null,
    });

    const req = new Request("http://localhost/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "new@example.com", password: "password123" }),
    });

    const res = await signupPost(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { needsEmailConfirmation?: boolean };
    expect(body.needsEmailConfirmation).toBe(true);
  });

  it("verifies Google OAuth accessToken and sets httpOnly session cookie", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "sb_google_user_1" } },
      error: null,
    });
    mockUserUpsert.mockResolvedValue({ id: "user_g1", language: "en" });

    const req = new Request("http://localhost/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken: "valid_jwt_access_token_12345" }),
    });

    const res = await oauthSessionPost(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("plainly_session=");
  });
});
