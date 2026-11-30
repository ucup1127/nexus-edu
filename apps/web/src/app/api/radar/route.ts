import { LearningDomain, SkillCategoryTag } from "@prisma/client";
import { NextResponse } from "next/server";
import {
  MACRO_REPORT_SKILL_MARKER,
  predictGlobalTrendsDirect,
  type GlobalMacroReport,
} from "@/lib/ai-services";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const latestForecast = await prisma.skillForecast.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { generatedBatchId: true, createdAt: true },
  });

  const [allBatchRows, skillNodes] = await Promise.all([
    latestForecast
      ? prisma.skillForecast.findMany({
          where: {
            userId: user.id,
            generatedBatchId: latestForecast.generatedBatchId,
          },
          orderBy: [{ horizon: "asc" }, { confidenceScore: "desc" }],
        })
      : Promise.resolve([]),
    prisma.skillNode.findMany({
      where: { userId: user.id },
      orderBy: [{ proficiency: "desc" }, { name: "asc" }],
    }),
  ]);

  const macroRow = allBatchRows.find(
    (r) => r.skillName === MACRO_REPORT_SKILL_MARKER
  );
  const forecasts = allBatchRows.filter(
    (r) => r.skillName !== MACRO_REPORT_SKILL_MARKER
  );

  const macroReport = macroRow
    ? (macroRow.signalSources as unknown as GlobalMacroReport)
    : null;

  return NextResponse.json({
    batchId: latestForecast?.generatedBatchId ?? null,
    generatedAt: latestForecast?.createdAt ?? null,
    macroReport,
    forecasts,
    skillNodes,
  });
}

export async function POST() {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const result = await predictGlobalTrendsDirect({ userId: user.id });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memindai tren global dari internet";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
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
        proficiency:
          body.proficiency !== undefined ? Number(body.proficiency) : undefined,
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
