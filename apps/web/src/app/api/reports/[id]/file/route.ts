import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import { decryptBuffer } from "@plainly/shared";
import { getObjectStorage } from "@plainly/storage";
import { getSessionUserId } from "@/lib/auth/session";
import { verifySignedFileToken } from "@/lib/auth/fileToken";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = await context.params;
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const exp = Number(url.searchParams.get("exp") ?? "0");

  if (!verifySignedFileToken(id, userId, token, exp)) {
    return NextResponse.json({ error: "INVALID_OR_EXPIRED_TOKEN" }, { status: 403 });
  }

  const report = await prisma.report.findFirst({
    where: { id, userId },
    select: { storageKey: true, mimeType: true },
  });

  if (!report?.storageKey || !report.mimeType) {
    return NextResponse.json({ error: "FILE_NOT_FOUND" }, { status: 404 });
  }

  const storage = getObjectStorage();
  const encryptedBytes = await storage.getObject(report.storageKey);
  const plaintext = decryptBuffer(encryptedBytes);

  return new NextResponse(new Uint8Array(plaintext), {
    status: 200,
    headers: {
      "Content-Type": report.mimeType,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
