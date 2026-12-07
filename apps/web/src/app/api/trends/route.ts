import { NextResponse } from "next/server";
import { prisma } from "@plainly/db";
import { getSessionUserId } from "@/lib/auth/session";
import { requireConsent } from "@/lib/consent";

export async function GET(): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const blocked = await requireConsent(userId, "process_reports");
  if (blocked) return blocked;

  const rows = await prisma.reportValue.findMany({
    where: {
      confirmed: true,
      report: { userId },
    },
    select: {
      testCode: true,
      value: true,
      unit: true,
      report: {
        select: {
          id: true,
          reportDate: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      report: { createdAt: "asc" },
    },
  });

  const series: Record<string, Array<{ date: string; value: number; unit: string }>> = {};
  for (const row of rows) {
    const date = row.report.reportDate ?? row.report.createdAt.toISOString().slice(0, 10);
    if (!series[row.testCode]) {
      series[row.testCode] = [];
    }
    series[row.testCode]!.push({
      date,
      value: row.value,
      unit: row.unit,
    });
  }

  return NextResponse.json({ series });
}
