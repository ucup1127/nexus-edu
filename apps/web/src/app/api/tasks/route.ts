import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const domain = req.nextUrl.searchParams.get("domain");

  const [tasks, syllabi] = await Promise.all([
    prisma.task.findMany({
      where: {
        userId: user.id,
        ...(domain ? { domain: domain as never } : {}),
      },
      include: {
        syllabus: { select: { id: true, title: true } },
        submissions: {
          orderBy: { submittedAt: "desc" },
          take: 3,
        },
        portfolioProject: { select: { id: true, slug: true, score: true } },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
    prisma.syllabus.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json({ tasks, syllabi });
}
