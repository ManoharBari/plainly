import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_SECRET = "dev-session-secret-change-in-production-32chars";

function getSecret(): string {
  return process.env.SESSION_SECRET ?? DEFAULT_SECRET;
}

export function createSignedFileToken(
  reportId: string,
  userId: string,
  ttlSeconds = 120,
  nowSeconds = Math.floor(Date.now() / 1000),
): { token: string; exp: number } {
  const exp = nowSeconds + ttlSeconds;
  const payload = `${reportId}:${userId}:${exp}`;
  const token = createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return { token, exp };
}

export function verifySignedFileToken(
  reportId: string,
  userId: string,
  token: string,
  exp: number,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!Number.isFinite(exp) || exp <= nowSeconds) return false;
  const payload = `${reportId}:${userId}:${exp}`;
  const expected = createHmac("sha256", getSecret()).update(payload).digest("base64url");
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
