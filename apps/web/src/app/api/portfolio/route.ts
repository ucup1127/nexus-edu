import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const projects = await prisma.portfolioProject.findMany({
    where: { isPublished: true },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { publishedAt: "desc" }],
  });

  return NextResponse.json({ projects });
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const id = String(body.id ?? "");
    if (!id) {
      return NextResponse.json({ error: "Project id is required" }, { status: 400 });
    }

    const updated = await prisma.portfolioProject.updateMany({
      where: { id, userId: user.id },
      data: {
        isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : undefined,
        featured: body.featured !== undefined ? Boolean(body.featured) : undefined,
      },
    });

    return NextResponse.json({ updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update portfolio project";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
