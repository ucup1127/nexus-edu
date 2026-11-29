import { LearningDomain, SkillCategoryTag } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { workerPost } from "@/lib/worker";

export async function GET() {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const latestForecast = await prisma.skillForecast.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { generatedBatchId: true, createdAt: true },
  });

  const [forecasts, skillNodes] = await Promise.all([
    latestForecast
      ? prisma.skillForecast.findMany({
          where: { userId: user.id, generatedBatchId: latestForecast.generatedBatchId },
          orderBy: [{ horizon: "asc" }, { confidenceScore: "desc" }],
        })
      : Promise.resolve([]),
    prisma.skillNode.findMany({
      where: { userId: user.id },
      orderBy: [{ proficiency: "desc" }, { name: "asc" }],
    }),
  ]);

  return NextResponse.json({
    batchId: latestForecast?.generatedBatchId ?? null,
    generatedAt: latestForecast?.createdAt ?? null,
    forecasts,
    skillNodes,
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json().catch(() => ({}));
    const result = await workerPost("/worker/predict-skills", {
      user_id: user.id,
      inject_top_n: Number(body.injectTopN ?? 3),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Skill prediction failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "Skill name is required" }, { status: 400 });
    }

    const node = await prisma.skillNode.upsert({
      where: { userId_name: { userId: user.id, name } },
      update: {
        domain: (body.domain as LearningDomain) ?? undefined,
        category: body.category ? String(body.category) : undefined,
        proficiency: body.proficiency !== undefined ? Number(body.proficiency) : undefined,
        quadrantTag: (body.quadrantTag as SkillCategoryTag) ?? undefined,
        lastPracticedAt: new Date(),
      },
      create: {
        userId: user.id,
        name,
        domain: (body.domain as LearningDomain) ?? LearningDomain.SOFTWARE_AI,
        category: String(body.category ?? "Engineering"),
        proficiency: Number(body.proficiency ?? 50),
        quadrantTag: (body.quadrantTag as SkillCategoryTag) ?? SkillCategoryTag.CORE,
        source: "MANUAL",
        lastPracticedAt: new Date(),
      },
    });

    return NextResponse.json({ skillNode: node });
  } catch (err) {
    const message = err instanceof Error ? err.message : "SkillNode update failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
