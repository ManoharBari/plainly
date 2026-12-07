import { prisma } from "@plainly/db";
import { NextResponse } from "next/server";

export interface AuditEntry {
  userId: string;
  action: string;
  resource: string;
}

/**
 * Records an audit log entry in Postgres.
 * Only action, resource, userId, and timestamp are stored.
 * Never log health values, transcripts, or raw phone numbers.
 */
export async function recordAuditLog(entry: AuditEntry): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: entry.userId,
      action: entry.action,
      resource: entry.resource,
    },
  });
}

/**
 * Higher-order API route middleware helper that records an audit log
 * whenever an authenticated request succeeds (status < 400).
 */
export function withAuditLog<TContext = unknown>(
  action: string,
  resource: string,
  handler: (req: Request, context: TContext, userId: string) => Promise<NextResponse>,
  getUserId: () => Promise<string | null>,
): (req: Request, context: TContext) => Promise<NextResponse> {
  return async (req: Request, context: TContext): Promise<NextResponse> => {
    const userId = await getUserId();
    if (!userId) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }

    const response = await handler(req, context, userId);
    if (response.status < 400) {
      await recordAuditLog({ userId, action, resource }).catch((err: unknown) => {
        console.error("[audit] Failed to record audit log:", (err as Error).message);
      });
    }
    return response;
  };
}
